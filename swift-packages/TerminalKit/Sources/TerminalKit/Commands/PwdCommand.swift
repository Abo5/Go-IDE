import Foundation
import Core

public struct PwdCommand: TerminalCommand {
    public let name = "pwd"
    public let capabilities: Set<Capability> = []

    public init() {}

    public func run(
        args: [String],
        stdin: [String],
        context: CommandContext
    ) async throws -> CommandOutput {
        if !args.isEmpty {
            return .failure("pwd: too many arguments", exitCode: 2)
        }
        let display = context.cwd.isEmpty ? "/" : "/" + context.cwd
        return .ok(display)
    }
}
