import Foundation

public enum CodexError: Error, LocalizedError {
    case actionNotFound(String)
    case handlerNotFound(handlerID: String, actionID: String)
    case capabilityDenied(Capability, actionID: String)
    case inputValidation(actionID: String, missing: [String])
    case cancelled
    case workflow(String)
    case manifest(ManifestError)

    public var errorDescription: String? {
        switch self {
        case .actionNotFound(let id):
            return "No manifest registered for action \"\(id)\""
        case .handlerNotFound(let h, let a):
            return "Handler \"\(h)\" not registered (required by action \"\(a)\")"
        case .capabilityDenied(let c, let a):
            return "Capability \"\(c.rawValue)\" denied for action \"\(a)\""
        case .inputValidation(let a, let missing):
            return "Invalid inputs for action \"\(a)\": missing \(missing.joined(separator: ", "))"
        case .cancelled:
            return "Action cancelled"
        case .workflow(let msg):
            return "Workflow error: \(msg)"
        case .manifest(let err):
            return "Manifest error: \(err)"
        }
    }
}
