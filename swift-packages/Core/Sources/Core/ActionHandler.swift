import Foundation

/// A value flowing into an action input. Mirrors the TS union; we use an
/// enum so the type system enforces what handlers can rely on.
public enum ActionInputValue: Sendable {
    case file(FilePointer)
    case files([FilePointer])
    case text(String)
    case texts([String])
    case url(String)
}

public extension ActionInputValue {
    /// Returns the contained array, treating singletons as a single-element
    /// array. Convenient for handlers that always want `[FilePointer]`.
    var asFiles: [FilePointer] {
        switch self {
        case .file(let f): return [f]
        case .files(let fs): return fs
        default: return []
        }
    }

    var asText: String? {
        if case .text(let s) = self { return s }
        return nil
    }

    var asURL: String? {
        if case .url(let s) = self { return s }
        return nil
    }
}

public typealias ActionInputs = [String: ActionInputValue]

public enum ActionOutputValue: Sendable {
    case file(FilePointer)
    case files([FilePointer])
    case text(String)
    case url(String)
}

public typealias ActionOutputs = [String: ActionOutputValue]

public typealias ActionParams = [String: ParamValue]

/// Per-invocation context handed to a handler. Cancellation is surfaced via
/// Swift's structured concurrency: handlers should call
/// `try Task.checkCancellation()` at safe points instead of polling a token.
public struct ActionContext: Sendable {
    public let actionID: String
    public let invocationID: String
    public let workspaceID: String?
    public let startedAt: Date
    public let logger: Logger

    public init(actionID: String,
                invocationID: String,
                workspaceID: String?,
                startedAt: Date,
                logger: Logger) {
        self.actionID = actionID
        self.invocationID = invocationID
        self.workspaceID = workspaceID
        self.startedAt = startedAt
        self.logger = logger
    }
}

/// A handler is the unit of execution behind a manifest. The handlerID in
/// the manifest selects this implementation at run time. A handler is
/// stateless from the registry's point of view; it may keep its own caches
/// behind an actor.
public protocol ActionHandler: Sendable {
    /// Symbolic id (e.g., "native.imageToPDF") referenced by manifests.
    var handlerID: String { get }

    func run(
        manifest: ActionManifest,
        inputs: ActionInputs,
        params: ActionParams,
        context: ActionContext
    ) async throws -> ActionOutputs
}
