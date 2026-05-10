import Foundation
import Core

public struct LsCommand: TerminalCommand {
    public let name = "ls"
    public let capabilities: Set<Capability> = [.readWorkspace]

    public init() {}

    public func run(
        args: [String],
        stdin: [String],
        context: CommandContext
    ) async throws -> CommandOutput {
        // Flags:
        //   -l : long format (size + name)
        //   -a : include nothing extra in v1 (no hidden files concept), accepted
        var longFormat = false
        var positional: [String] = []
        for arg in args {
            switch arg {
            case "-l": longFormat = true
            case "-a": continue
            case "-la", "-al": longFormat = true
            default:
                if arg.hasPrefix("-") {
                    return .failure("ls: unknown option \(arg)", exitCode: 2)
                }
                positional.append(arg)
            }
        }

        let target = positional.first ?? ""
        let resolved: String
        do {
            resolved = try context.resolve(target)
        } catch {
            return .failure("ls: \(error.localizedDescription)", exitCode: 1)
        }

        let entries: [VFSEntry]
        do {
            entries = try await context.fs.list(at: resolved)
        } catch let err as VFSError {
            return .failure("ls: \(err.localizedDescription)", exitCode: 1)
        }

        let lines = entries.map { entry -> String in
            if longFormat {
                let kind = entry.isDirectory ? "d" : "-"
                return String(format: "%@ %10lld  %@", kind, entry.sizeBytes, entry.name)
            }
            return entry.isDirectory ? entry.name + "/" : entry.name
        }
        return CommandOutput(stdout: lines, stderr: [], exitCode: 0)
    }
}
