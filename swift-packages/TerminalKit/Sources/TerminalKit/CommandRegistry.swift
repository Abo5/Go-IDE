import Foundation
import Core

public enum DispatchError: Error, Equatable, Sendable, LocalizedError {
    case unknownCommand(String)
    case capabilityDenied(command: String, capability: Capability)

    public var errorDescription: String? {
        switch self {
        case .unknownCommand(let n):
            return "Unknown command: \(n)"
        case .capabilityDenied(let c, let cap):
            return "Command \"\(c)\" lacks capability \(cap.rawValue)"
        }
    }
}

/// Closed registry: commands are registered once at boot. There is no
/// runtime install path. This is enforced by the App Store risk posture
/// (see ADR-0002).
public actor CommandRegistry {
    private var commands: [String: any TerminalCommand] = [:]
    private let policy: any CapabilityPolicy
    private let audit: any CommandAuditSink
    private let clock: () -> Date

    public init(
        policy: any CapabilityPolicy = AllowAllPolicy(),
        audit: any CommandAuditSink = InMemoryCommandAuditSink(),
        clock: @escaping () -> Date = Date.init
    ) {
        self.policy = policy
        self.audit = audit
        self.clock = clock
    }

    public func register(_ command: any TerminalCommand) throws {
        if commands[command.name] != nil {
            throw DispatchError.unknownCommand("Already registered: \(command.name)")
        }
        commands[command.name] = command
    }

    public func registerAll(_ commands: [any TerminalCommand]) throws {
        for c in commands { try register(c) }
    }

    public func has(_ name: String) -> Bool { commands[name] != nil }
    public func names() -> [String] { Array(commands.keys).sorted() }
    public func get(_ name: String) -> (any TerminalCommand)? { commands[name] }

    /// Dispatches a parsed pipeline. Each command's stdout becomes the next
    /// command's stdin. The pipeline's exit code is the *last* command's;
    /// if any earlier command returns a non-zero code, the pipeline still
    /// continues (matching shell `set +e` default), but the final code is
    /// the last one. This keeps semantics predictable for tests; v2 may
    /// add `set -o pipefail`.
    public func dispatch(
        pipeline: Pipeline,
        context: CommandContext
    ) async throws -> CommandOutput {
        var stdin: [String] = []
        var lastOut = CommandOutput.empty

        for (i, invocation) in pipeline.commands.enumerated() {
            try Task.checkCancellation()

            guard let command = commands[invocation.name] else {
                let msg = "command not found: \(invocation.name)"
                await recordAudit(
                    invocation: invocation,
                    context: context,
                    capabilities: [],
                    exitCode: 127,
                    startedAt: clock(),
                    finishedAt: clock(),
                    status: .unknown,
                    errorMessage: msg
                )
                throw DispatchError.unknownCommand(invocation.name)
            }

            // Capability gate.
            for cap in command.capabilities {
                let granted = policy.isGranted(
                    cap, actionID: "terminal.\(invocation.name)",
                    workspaceID: context.workspaceID
                )
                if !granted {
                    await recordAudit(
                        invocation: invocation,
                        context: context,
                        capabilities: Array(command.capabilities),
                        exitCode: 126,
                        startedAt: clock(),
                        finishedAt: clock(),
                        status: .denied,
                        errorMessage: "denied: \(cap.rawValue)"
                    )
                    throw DispatchError.capabilityDenied(command: invocation.name, capability: cap)
                }
            }

            let started = clock()
            do {
                let out = try await command.run(
                    args: invocation.args,
                    stdin: stdin,
                    context: context
                )
                let finished = clock()
                await recordAudit(
                    invocation: invocation,
                    context: context,
                    capabilities: Array(command.capabilities),
                    exitCode: out.exitCode,
                    startedAt: started,
                    finishedAt: finished,
                    status: out.exitCode == 0 ? .ok : .error,
                    errorMessage: nil
                )
                stdin = out.stdout
                lastOut = out

                // Last command may carry stdout redirect — the dispatcher
                // performs the write so commands stay free of FS coupling
                // for that concern.
                if i == pipeline.commands.count - 1, let redirect = invocation.stdoutRedirect {
                    let resolvedTarget = try context.resolve(redirect.target)
                    let payload = (out.stdout.joined(separator: "\n") + "\n").data(using: .utf8) ?? Data()
                    try await context.fs.write(payload, to: resolvedTarget, append: redirect.append)
                    // Consumed by redirection: empty out the visible stdout.
                    lastOut = CommandOutput(stdout: [], stderr: out.stderr, exitCode: out.exitCode)
                }
            } catch is CancellationError {
                await recordAudit(
                    invocation: invocation,
                    context: context,
                    capabilities: Array(command.capabilities),
                    exitCode: 130,
                    startedAt: started,
                    finishedAt: clock(),
                    status: .cancelled,
                    errorMessage: "cancelled"
                )
                throw CancellationError()
            } catch {
                await recordAudit(
                    invocation: invocation,
                    context: context,
                    capabilities: Array(command.capabilities),
                    exitCode: 1,
                    startedAt: started,
                    finishedAt: clock(),
                    status: .error,
                    errorMessage: error.localizedDescription
                )
                throw error
            }
        }

        return lastOut
    }

    public func auditEntries(limit: Int? = nil) async -> [CommandAuditEntry] {
        await audit.list(limit: limit)
    }

    private func recordAudit(
        invocation: CommandInvocation,
        context: CommandContext,
        capabilities: [Capability],
        exitCode: Int32,
        startedAt: Date,
        finishedAt: Date,
        status: CommandAuditStatus,
        errorMessage: String?
    ) async {
        let entry = CommandAuditEntry(
            sessionID: context.sessionID,
            workspaceID: context.workspaceID,
            command: invocation.name,
            argsSummary: summarizeArgs(invocation.args),
            capabilitiesUsed: capabilities,
            exitCode: exitCode,
            durationMs: max(0, Int(finishedAt.timeIntervalSince(startedAt) * 1000)),
            startedAt: startedAt,
            status: status,
            errorMessage: errorMessage
        )
        await audit.record(entry)
    }
}
