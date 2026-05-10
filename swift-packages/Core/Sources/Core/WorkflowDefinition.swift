import Foundation

public struct WorkflowStepBinding: Codable, Sendable {
    public let to: String
    public let from: String

    public init(to: String, from: String) {
        self.to = to
        self.from = from
    }
}

public struct WorkflowStep: Codable, Sendable {
    public let actionID: String
    public let bindings: [WorkflowStepBinding]
    public let params: [String: ParamValue]

    public init(actionID: String,
                bindings: [WorkflowStepBinding] = [],
                params: [String: ParamValue] = [:]) {
        self.actionID = actionID
        self.bindings = bindings
        self.params = params
    }
}

public enum ParamValue: Codable, Sendable {
    case string(String)
    case number(Double)
    case boolean(Bool)

    public init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let v = try? c.decode(Bool.self)   { self = .boolean(v); return }
        if let v = try? c.decode(Double.self) { self = .number(v); return }
        let v = try c.decode(String.self)
        self = .string(v)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .string(let v):  try c.encode(v)
        case .number(let v):  try c.encode(v)
        case .boolean(let v): try c.encode(v)
        }
    }
}

public struct WorkflowDefinition: Codable, Sendable {
    public let id: String
    public let version: String
    public let displayName: String
    public let schemaVersion: Int
    public let inputs: [String: ParamValue]
    public let params: [String: ParamValue]
    public let steps: [WorkflowStep]

    public init(
        id: String,
        version: String,
        displayName: String,
        schemaVersion: Int = 1,
        inputs: [String: ParamValue] = [:],
        params: [String: ParamValue] = [:],
        steps: [WorkflowStep]
    ) {
        self.id = id
        self.version = version
        self.displayName = displayName
        self.schemaVersion = schemaVersion
        self.inputs = inputs
        self.params = params
        self.steps = steps
    }
}
