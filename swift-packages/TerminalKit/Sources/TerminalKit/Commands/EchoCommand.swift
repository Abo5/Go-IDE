import Foundation
import Core

public struct EchoCommand: TerminalCommand {
    public let name = "echo"
    public let capabilities: Set<Capability> = []

    public init() {}

    public func run(
        args: [String],
        stdin: [String],
        context: CommandContext
    ) async throws -> CommandOutput {
        // POSIX-ish: -n suppresses the trailing newline. Since we work in
        // line-arrays, that means no trailing empty line marker. v1 just
        // joins args with spaces.
        var trailingNewline = true
        var positional = args
        if positional.first == "-n" {
            trailingNewline = false
            positional.removeFirst()
        }
        let joined = positional.joined(separator: " ")
        var lines = [joined]
        if !trailingNewline && lines == [""] { lines = [] }
        return CommandOutput(stdout: lines, stderr: [], exitCode: 0)
    }
}
