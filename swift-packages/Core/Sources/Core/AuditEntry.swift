import Foundation

public enum AuditStatus: String, Codable, Sendable {
    case ok, error, cancelled, denied
}

public struct AuditEntry: Codable, Sendable {
    public let invocationID: String
    public let actionID: String
    public let workspaceID: String?
    public let startedAt: Date
    public let finishedAt: Date
    public let durationMs: Int
    public let capabilitiesUsed: [Capability]
    public let status: AuditStatus
    public let errorName: String?
    public let errorMessage: String?

    public init(
        invocationID: String,
        actionID: String,
        workspaceID: String?,
        startedAt: Date,
        finishedAt: Date,
        capabilitiesUsed: [Capability],
        status: AuditStatus,
        errorName: String? = nil,
        errorMessage: String? = nil
    ) {
        self.invocationID = invocationID
        self.actionID = actionID
        self.workspaceID = workspaceID
        self.startedAt = startedAt
        self.finishedAt = finishedAt
        self.durationMs = max(0, Int(finishedAt.timeIntervalSince(startedAt) * 1000))
        self.capabilitiesUsed = capabilitiesUsed
        self.status = status
        self.errorName = errorName
        self.errorMessage = errorMessage
    }
}

public protocol AuditSink: Sendable {
    func record(_ entry: AuditEntry) async
    func list(limit: Int?) async -> [AuditEntry]
}

public actor InMemoryAuditSink: AuditSink {
    private var entries: [AuditEntry] = []
    private let maxEntries: Int

    public init(maxEntries: Int = 1000) { self.maxEntries = maxEntries }

    public func record(_ entry: AuditEntry) {
        entries.append(entry)
        if entries.count > maxEntries {
            entries.removeFirst(entries.count - maxEntries)
        }
    }

    public func list(limit: Int? = nil) -> [AuditEntry] {
        guard let limit, limit < entries.count else { return entries }
        return Array(entries.suffix(limit))
    }
}
