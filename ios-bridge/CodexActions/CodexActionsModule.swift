// CodexActionsModule.swift
//
// React Native bridge for the Action Registry. JS sees:
//   list() -> manifests[]
//   run(actionID, inputs, params, workspaceID?) -> {outputs, durationMs}
//
// The actual handlers (Image→PDF via PDFKit, OCR via Vision, …) are
// registered on the Swift side at module init. JS never executes the
// handler logic — it dispatches by id.

import Foundation
import React
import Core

@objc(CodexActionsNative)
public final class CodexActionsModule: NSObject {

    @objc public static func requiresMainQueueSetup() -> Bool { false }

    @objc public func methodQueue() -> DispatchQueue {
        DispatchQueue(label: "codex.actions.module")
    }

    /// One registry per app. Bootstrapping (load JSON manifests + register
    /// native handlers) happens at AppDelegate init time. This module just
    /// drives it.
    private static let shared: ActionRegistry = ActionRegistry()
    private var bootstrapped = false

    @objc(list:rejecter:)
    public func list(
        _ resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        Task {
            await ensureBootstrap()
            let manifests = await Self.shared.list()
            do {
                let encoded = try manifests.map { manifest -> [String: Any] in
                    let data = try JSONEncoder().encode(manifest)
                    let any = try JSONSerialization.jsonObject(with: data)
                    return any as? [String: Any] ?? [:]
                }
                resolve(encoded)
            } catch {
                reject("encode_failed", error.localizedDescription, error)
            }
        }
    }

    @objc(run:inputs:params:workspaceID:resolver:rejecter:)
    public func run(
        _ actionID: NSString,
        inputs: NSDictionary,
        params: NSDictionary,
        workspaceID: NSString?,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        let actionIDStr = actionID as String
        Task {
            await ensureBootstrap()
            let started = Date()
            do {
                let parsedInputs = try Self.parseInputs(inputs)
                let parsedParams = try Self.parseParams(params)
                let outputs = try await Self.shared.run(
                    actionID: actionIDStr,
                    inputs: parsedInputs,
                    params: parsedParams,
                    workspaceID: workspaceID as String?
                )
                let serializedOutputs = Self.serialize(outputs)
                resolve([
                    "outputs": serializedOutputs,
                    "durationMs": Int(Date().timeIntervalSince(started) * 1000)
                ])
            } catch {
                reject("action_failed", error.localizedDescription, error)
            }
        }
    }

    // MARK: - Bootstrap

    private func ensureBootstrap() async {
        if bootstrapped { return }
        bootstrapped = true
        // TODO: load bundled JSON manifests + register native handlers.
        // Each handler is implemented as a separate Swift file under
        // `ios-bridge/CodexActions/Handlers/`.
    }

    // MARK: - Wire ↔ typed conversions

    private static func parseInputs(_ raw: NSDictionary) throws -> ActionInputs {
        var out: ActionInputs = [:]
        for (k, v) in raw {
            guard let key = k as? String else { continue }
            out[key] = try toInputValue(v)
        }
        return out
    }

    private static func parseParams(_ raw: NSDictionary) throws -> ActionParams {
        var out: ActionParams = [:]
        for (k, v) in raw {
            guard let key = k as? String else { continue }
            if let s = v as? String { out[key] = .string(s) }
            else if let n = v as? NSNumber {
                if CFNumberGetType(n) == .charType {
                    out[key] = .boolean(n.boolValue)
                } else {
                    out[key] = .number(n.doubleValue)
                }
            }
        }
        return out
    }

    private static func toInputValue(_ v: Any) throws -> ActionInputValue {
        if let s = v as? String { return .text(s) }
        if let arr = v as? [Any] {
            // Heuristic: if every element is a dict with "id"+"path", treat
            // as files; otherwise as texts.
            if arr.allSatisfy({ $0 is [String: Any] }) {
                let pointers = try arr.compactMap { try toFilePointer($0 as? [String: Any] ?? [:]) }
                return .files(pointers)
            }
            return .texts(arr.compactMap { $0 as? String })
        }
        if let d = v as? [String: Any] {
            return .file(try toFilePointer(d))
        }
        throw NSError(domain: "CodexActions", code: 400,
                      userInfo: [NSLocalizedDescriptionKey: "unsupported input type"])
    }

    private static func toFilePointer(_ d: [String: Any]) throws -> FilePointer {
        guard
            let id = d["id"] as? String,
            let path = d["path"] as? String,
            let mime = d["mime"] as? String,
            let displayName = d["displayName"] as? String
        else {
            throw NSError(domain: "CodexActions", code: 400,
                          userInfo: [NSLocalizedDescriptionKey: "malformed FilePointer"])
        }
        let size = (d["sizeBytes"] as? NSNumber)?.int64Value ?? 0
        let stagedAtMs = (d["stagedAt"] as? NSNumber)?.doubleValue ?? Date().timeIntervalSince1970 * 1000
        return FilePointer(
            id: id, path: path, mime: mime,
            sizeBytes: size, displayName: displayName,
            stagedAt: Date(timeIntervalSince1970: stagedAtMs / 1000)
        )
    }

    private static func serialize(_ outputs: ActionOutputs) -> [String: Any] {
        var dict: [String: Any] = [:]
        for (k, v) in outputs {
            switch v {
            case .file(let f): dict[k] = serialize(filePointer: f)
            case .files(let fs): dict[k] = fs.map(serialize)
            case .text(let s): dict[k] = s
            case .url(let u): dict[k] = ["url": u]
            }
        }
        return dict
    }

    private static func serialize(filePointer f: FilePointer) -> [String: Any] {
        [
            "id": f.id,
            "path": f.path,
            "mime": f.mime,
            "sizeBytes": f.sizeBytes,
            "displayName": f.displayName,
            "stagedAt": Int(f.stagedAt.timeIntervalSince1970 * 1000)
        ]
    }
}
