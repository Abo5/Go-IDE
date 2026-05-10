import Foundation
import Core

public struct CatCommand: TerminalCommand {
    public let name = "cat"
    public let capabilities: Set<Capability> = [.readWorkspace]

    public init() {}

    public func run(
        args: [String],
        stdin: [String],
        context: CommandContext
    ) async throws -> CommandOutput {
        // No args: pass stdin through.
        if args.isEmpty {
            return CommandOutput(stdout: stdin, stderr: [], exitCode: 0)
        }

        var combined: [String] = []
        var anyError = false
        var lastError: String? = nil

        for arg in args {
            do {
                let resolved = try context.resolve(arg)
                let data = try await context.fs.read(at: resolved)
                let text = String(data: data, encoding: .utf8) ?? ""
                // Split into lines without losing empties; trim a single
                // trailing newline so chained pipes don't accumulate blanks.
                var lines = text.components(separatedBy: "\n")
                if lines.last == "" { lines.removeLast() }
                combined.append(contentsOf: lines)
            } catch {
                anyError = true
                lastError = "cat: \(arg): \(error.localizedDescription)"
            }
        }

        if anyError, let msg = lastError {
            return CommandOutput(stdout: combined, stderr: [msg], exitCode: 1)
        }
        return CommandOutput(stdout: combined, stderr: [], exitCode: 0)
    }
}
