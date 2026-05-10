import Foundation
import Core

public enum CommandAuditStatus: String, Codable, Sendable {
    case ok, error, cancelled, denied, unknown
}

public struct CommandAuditEntry: Codable, Sendable {
    public let sessionID: String
    public let workspaceID: String?
    public let command: String
    /// Args are stored as redacted summary (count, first few) — full args
    /// are not persisted to keep PII out of the log.
    public let argsSummary: String
    public let capabilitiesUsed: [Capability]
    public let exitCode: Int32
    public let durationMs: Int
    public let startedAt: Date
    public let status: CommandAuditStatus
    public let errorMessage: String?

    public init(
        sessionID: String,
        workspaceID: String?,
        command: String,
        argsSummary: String,
        capabilitiesUsed: [Capability],
        exitCode: Int32,
        durationMs: Int,
        startedAt: Date,
        status: CommandAuditStatus,
        errorMessage: String? = nil
    ) {
        self.sessionID = sessionID
        self.workspaceID = workspaceID
        self.command = command
        self.argsSummary = argsSummary
        self.capabilitiesUsed = capabilitiesUsed
        self.exitCode = exitCode
        self.durationMs = durationMs
        self.startedAt = startedAt
        self.status = status
        self.errorMessage = errorMessage
    }
}

public protocol CommandAuditSink: Sendable {
    func record(_ entry: CommandAuditEntry) async
    func list(limit: Int?) async -> [CommandAuditEntry]
}

public actor InMemoryCommandAuditSink: CommandAuditSink {
    private var entries: [CommandAuditEntry] = []
    private let maxEntries: Int

    public init(maxEntries: Int = 1000) { self.maxEntries = maxEntries }

    public func record(_ entry: CommandAuditEntry) {
        entries.append(entry)
        if entries.count > maxEntries {
            entries.removeFirst(entries.count - maxEntries)
        }
    }

    public func list(limit: Int? = nil) -> [CommandAuditEntry] {
        guard let limit, limit < entries.count else { return entries }
        return Array(entries.suffix(limit))
    }
}

func summarizeArgs(_ args: [String], maxItems: Int = 3, maxLen: Int = 16) -> String {
    if args.isEmpty { return "<no args>" }
    let kept = args.prefix(maxItems).map { arg -> String in
        let s = arg.count > maxLen ? String(arg.prefix(maxLen)) + "…" : arg
        // Remove obvious secrets-looking patterns: long alphanumeric runs.
        return s.replacingOccurrences(
            of: #"[A-Za-z0-9]{24,}"#,
            with: "[redacted]",
            options: .regularExpression
        )
    }
    let extra = args.count > maxItems ? " (+\(args.count - maxItems) more)" : ""
    return "[\(args.count)] " + kept.joined(separator: " ") + extra
}
