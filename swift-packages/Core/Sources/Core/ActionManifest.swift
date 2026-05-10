import Foundation

public enum ActionCategory: String, Codable, Sendable {
    case pdf, image, text, workspace, developer, utility
}

public struct ActionInputDef: Codable, Sendable {
    public let name: String
    public let type: FileType
    public let multiple: Bool
    public let required: Bool

    public init(name: String, type: FileType, multiple: Bool = false, required: Bool = true) {
        self.name = name
        self.type = type
        self.multiple = multiple
        self.required = required
    }
}

public struct ActionOutputDef: Codable, Sendable {
    public let name: String
    public let type: FileType

    public init(name: String, type: FileType) {
        self.name = name
        self.type = type
    }
}

public enum ActionParameterDef: Codable, Sendable {
    case stringParam(name: String, required: Bool, default: String?)
    case numberParam(name: String, required: Bool, default: Double?, min: Double?, max: Double?)
    case booleanParam(name: String, required: Bool, default: Bool?)
    case enumParam(name: String, required: Bool, values: [String], default: String?)

    enum CodingKeys: String, CodingKey {
        case name, type, required, `default`, min, max, values
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let name = try c.decode(String.self, forKey: .name)
        let type = try c.decode(String.self, forKey: .type)
        let required = (try? c.decode(Bool.self, forKey: .required)) ?? false
        switch type {
        case "string":
            self = .stringParam(name: name, required: required,
                                default: try? c.decode(String.self, forKey: .default))
        case "number":
            self = .numberParam(name: name, required: required,
                                default: try? c.decode(Double.self, forKey: .default),
                                min: try? c.decode(Double.self, forKey: .min),
                                max: try? c.decode(Double.self, forKey: .max))
        case "boolean":
            self = .booleanParam(name: name, required: required,
                                 default: try? c.decode(Bool.self, forKey: .default))
        case "enum":
            self = .enumParam(name: name, required: required,
                              values: try c.decode([String].self, forKey: .values),
                              default: try? c.decode(String.self, forKey: .default))
        default:
            throw DecodingError.dataCorruptedError(
                forKey: .type, in: c,
                debugDescription: "Unknown parameter type: \(type)"
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case let .stringParam(name, required, def):
            try c.encode(name, forKey: .name)
            try c.encode("string", forKey: .type)
            try c.encode(required, forKey: .required)
            try c.encodeIfPresent(def, forKey: .default)
        case let .numberParam(name, required, def, mn, mx):
            try c.encode(name, forKey: .name)
            try c.encode("number", forKey: .type)
            try c.encode(required, forKey: .required)
            try c.encodeIfPresent(def, forKey: .default)
            try c.encodeIfPresent(mn, forKey: .min)
            try c.encodeIfPresent(mx, forKey: .max)
        case let .booleanParam(name, required, def):
            try c.encode(name, forKey: .name)
            try c.encode("boolean", forKey: .type)
            try c.encode(required, forKey: .required)
            try c.encodeIfPresent(def, forKey: .default)
        case let .enumParam(name, required, values, def):
            try c.encode(name, forKey: .name)
            try c.encode("enum", forKey: .type)
            try c.encode(required, forKey: .required)
            try c.encode(values, forKey: .values)
            try c.encodeIfPresent(def, forKey: .default)
        }
    }
}

public struct ActionManifest: Codable, Sendable {
    public let id: String
    public let version: String
    public let displayName: [String: String]
    public let description: [String: String]?
    public let icon: String?
    public let category: ActionCategory
    public let inputs: [ActionInputDef]
    public let outputs: [ActionOutputDef]
    public let parameters: [ActionParameterDef]
    public let capabilities: [Capability]
    public let handler: String
    public let expectedDurationMs: Int?
    public let minIOS: String?
    public let signature: String?

    public init(
        id: String,
        version: String,
        displayName: [String: String],
        description: [String: String]? = nil,
        icon: String? = nil,
        category: ActionCategory,
        inputs: [ActionInputDef] = [],
        outputs: [ActionOutputDef],
        parameters: [ActionParameterDef] = [],
        capabilities: [Capability] = [],
        handler: String,
        expectedDurationMs: Int? = nil,
        minIOS: String? = nil,
        signature: String? = nil
    ) {
        self.id = id
        self.version = version
        self.displayName = displayName
        self.description = description
        self.icon = icon
        self.category = category
        self.inputs = inputs
        self.outputs = outputs
        self.parameters = parameters
        self.capabilities = capabilities
        self.handler = handler
        self.expectedDurationMs = expectedDurationMs
        self.minIOS = minIOS
        self.signature = signature
    }
}

public enum ManifestError: Error {
    case invalidID(String)
    case invalidVersion(String)
    case missingOutputs
}

public extension ActionManifest {
    /// Loads a manifest from raw JSON bytes.
    static func load(from data: Data) throws -> ActionManifest {
        let decoder = JSONDecoder()
        let manifest = try decoder.decode(ActionManifest.self, from: data)
        try manifest.validate()
        return manifest
    }

    func validate() throws {
        let idPattern = #"^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$"#
        if id.range(of: idPattern, options: .regularExpression) == nil {
            throw ManifestError.invalidID(id)
        }
        let verPattern = #"^\d+\.\d+\.\d+$"#
        if version.range(of: verPattern, options: .regularExpression) == nil {
            throw ManifestError.invalidVersion(version)
        }
        if outputs.isEmpty {
            throw ManifestError.missingOutputs
        }
    }
}
