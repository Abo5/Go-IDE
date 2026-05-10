import Foundation

/// A capability is a fine-grained permission that an action declares it needs.
/// Strings here MUST stay in sync with `src/core/types/capabilities.ts`.
public enum Capability: String, Codable, CaseIterable, Sendable {
    case readWorkspace      = "read.workspace"
    case writeWorkspace     = "write.workspace"
    case readShared         = "read.shared"
    case writeShared        = "write.shared"
    case networkCloudBuild  = "network.cloudbuild"
    case networkCloudLSP    = "network.cloudlsp"
    case networkModuleResolver = "network.module_resolver"
    case ocrText            = "ocr.text"
    case pdfRead            = "pdf.read"
    case pdfWrite           = "pdf.write"
}

public protocol CapabilityPolicy: Sendable {
    func isGranted(_ capability: Capability,
                   actionID: String,
                   workspaceID: String?) -> Bool
}

public struct AllowAllPolicy: CapabilityPolicy {
    public init() {}
    public func isGranted(_: Capability, actionID: String, workspaceID: String?) -> Bool { true }
}

public struct DenyAllPolicy: CapabilityPolicy {
    public init() {}
    public func isGranted(_: Capability, actionID: String, workspaceID: String?) -> Bool { false }
}

public struct StaticPolicy: CapabilityPolicy {
    private let granted: Set<Capability>
    public init(granted: Set<Capability>) { self.granted = granted }
    public func isGranted(_ capability: Capability,
                          actionID: String,
                          workspaceID: String?) -> Bool {
        granted.contains(capability)
    }
}
