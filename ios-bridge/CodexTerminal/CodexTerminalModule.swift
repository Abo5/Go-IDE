// CodexTerminalModule.swift
//
// React Native bridge for TerminalKit.
//
// JS-side surface (see src/native/types.ts → CodexTerminalNative):
//   startSession(workspaceID) -> sessionID
//   pollEvents(sessionID) -> NativeTerminalEvent[]
//   executeCommand(sessionID, line) -> void
//   cancel(sessionID) -> void
//   closeSession(sessionID) -> void
//
// Threading: every method dispatches into a Swift Task so the JS thread
// is never blocked. Sessions live in an actor-protected dictionary.

import Foundation
import React
import Core
import TerminalKit

@objc(CodexTerminalNative)
public final class CodexTerminalModule: NSObject {

    // MARK: - RN module config

    @objc public static func requiresMainQueueSetup() -> Bool { false }

    @objc public func methodQueue() -> DispatchQueue {
        DispatchQueue(label: "codex.terminal.module")
    }

    // MARK: - State

    private actor State {
        var sessions: [String: TerminalSession] = [:]
        var buffers: [String: [TerminalEvent]] = [:]
        var pumpTasks: [String: Task<Void, Never>] = [:]

        func add(_ id: String, session: TerminalSession) {
            sessions[id] = session
            buffers[id] = []
        }

        func session(_ id: String) -> TerminalSession? { sessions[id] }
        func appendEvents(_ id: String, _ events: [TerminalEvent]) {
            buffers[id, default: []].append(contentsOf: events)
        }
        func drain(_ id: String) -> [TerminalEvent] {
            let out = buffers[id] ?? []
            buffers[id] = []
            return out
        }
        func setPump(_ id: String, task: Task<Void, Never>) {
            pumpTasks[id]?.cancel()
            pumpTasks[id] = task
        }
        func close(_ id: String) {
            pumpTasks[id]?.cancel()
            pumpTasks.removeValue(forKey: id)
            sessions.removeValue(forKey: id)
            buffers.removeValue(forKey: id)
        }
    }
    private let state = State()

    /// Per-app singleton. Production wires a real workspace VFS via DI.
    private lazy var registry: CommandRegistry = {
        let r = CommandRegistry()
        Task { try? await r.registerAll(Builtins.all()) }
        return r
    }()

    private lazy var fs: any VirtualFileSystem = InMemoryVFS()

    // MARK: - Methods

    @objc(startSession:resolver:rejecter:)
    public func startSession(
        _ workspaceID: NSString?,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        let wsID = workspaceID as String?
        Task {
            let session = TerminalSession(
                workspaceID: wsID,
                registry: registry,
                fs: fs
            )
            let id = await session.sessionID
            await state.add(id, session: session)
            resolve(id)
        }
    }

    @objc(executeCommand:line:resolver:rejecter:)
    public func executeCommand(
        _ sessionID: NSString,
        line: NSString,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        let id = sessionID as String
        let cmd = line as String
        Task {
            guard let session = await state.session(id) else {
                reject("no_session", "session not found", nil); return
            }
            let stream = await session.execute(cmd)
            let pump = Task<Void, Never> {
                do {
                    for try await event in stream {
                        await state.appendEvents(id, [event])
                    }
                } catch {
                    await state.appendEvents(id, [
                        .stderr("internal error: \(error.localizedDescription)"),
                        .exit(1)
                    ])
                }
            }
            await state.setPump(id, task: pump)
            resolve(NSNull())
        }
    }

    @objc(pollEvents:resolver:rejecter:)
    public func pollEvents(
        _ sessionID: NSString,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        let id = sessionID as String
        Task {
            let drained = await state.drain(id)
            resolve(drained.map(serialize))
        }
    }

    @objc(cancel:resolver:rejecter:)
    public func cancel(
        _ sessionID: NSString,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        let id = sessionID as String
        Task {
            // Best-effort: cancel the pump; running command sees CancellationError.
            await state.setPump(id, task: Task<Void, Never> {})
            resolve(NSNull())
        }
    }

    @objc(closeSession:resolver:rejecter:)
    public func closeSession(
        _ sessionID: NSString,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        let id = sessionID as String
        Task {
            await state.close(id)
            resolve(NSNull())
        }
    }

    // MARK: - Serialization

    private func serialize(_ event: TerminalEvent) -> [String: Any] {
        switch event {
        case .stdout(let s):
            return ["type": "stdout", "text": s]
        case .stderr(let s):
            return ["type": "stderr", "text": s]
        case .clear:
            return ["type": "clear"]
        case .exit(let c):
            return ["type": "exit", "exitCode": Int(c)]
        case .parseError(let msg, let pos):
            var d: [String: Any] = ["type": "parseError", "text": msg]
            if let pos { d["position"] = pos }
            return d
        case .unknownCommand(let n):
            return ["type": "unknownCommand", "text": n]
        }
    }
}
