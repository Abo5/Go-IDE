import Foundation
import Core

/// Result of a single command invocation.
public struct CommandOutput: Equatable, Sendable {
    public let stdout: [String]
    public let stderr: [String]
    public let exitCode: Int32

    public init(stdout: [String] = [], stderr: [String] = [], exitCode: Int32 = 0) {
        self.stdout = stdout
        self.stderr = stderr
        self.exitCode = exitCode
    }

    /// Convenience: a single-line success.
    public static func ok(_ line: String) -> CommandOutput {
        CommandOutput(stdout: [line], stderr: [], exitCode: 0)
    }

    /// Convenience: a single-line failure.
    public static func failure(_ line: String, exitCode: Int32 = 1) -> CommandOutput {
        CommandOutput(stdout: [], stderr: [line], exitCode: exitCode)
    }

    public static let empty = CommandOutput()
}

/// Per-invocation context handed to a command. Cancellation flows via
/// Swift Concurrency: commands should call `try Task.checkCancellation()`
/// at safe points.
public struct CommandContext: Sendable {
    public let sessionID: String
    public let workspaceID: String?
    public let cwd: String
    public let env: [String: String]
    public let fs: any VirtualFileSystem
    public let logger: Logger

    public init(
        sessionID: String,
        workspaceID: String?,
        cwd: String,
        env: [String: String],
        fs: any VirtualFileSystem,
        logger: Logger
    ) {
        self.sessionID = sessionID
        self.workspaceID = workspaceID
        self.cwd = cwd
        self.env = env
        self.fs = fs
        self.logger = logger
    }

    /// Resolves an arg path relative to cwd into a virtual path. Rejects
    /// `..` and absolute paths the same way `normalizeVirtualPath` does.
    public func resolve(_ argPath: String) throws -> String {
        // Absolute virtual paths start with "/".
        if argPath.hasPrefix("/") {
            return try normalizeVirtualPath(argPath)
        }
        let combined = cwd.isEmpty ? argPath : cwd + "/" + argPath
        return try normalizeVirtualPath(combined)
    }
}

/// A command is a Swift type registered in the CommandRegistry. The runner
/// dispatches by name; capabilities are checked before run().
public protocol TerminalCommand: Sendable {
    var name: String { get }
    var capabilities: Set<Capability> { get }

    func run(
        args: [String],
        stdin: [String],
        context: CommandContext
    ) async throws -> CommandOutput
}

public extension TerminalCommand {
    var capabilities: Set<Capability> { [] }
}
