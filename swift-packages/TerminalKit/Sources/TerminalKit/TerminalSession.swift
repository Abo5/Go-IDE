import Foundation
import Core

/// One terminal session. Holds session-scoped state (cwd, env, history)
/// and delegates execution to a `CommandRegistry`. Sessions are isolated
/// by the actor; the UI may hold many concurrently.
public actor TerminalSession {
    public let sessionID: String
    public let workspaceID: String?
    public private(set) var cwd: String
    public private(set) var env: [String: String]
    private(set) var history: [String] = []

    private let registry: CommandRegistry
    private let fs: any VirtualFileSystem
    private let logger: Logger
    private let lexer = Lexer()
    private let parser = Parser()

    public init(
        sessionID: String = UUID().uuidString,
        workspaceID: String? = nil,
        cwd: String = "",
        env: [String: String] = ["TERM": "codex-terminal-1"],
        registry: CommandRegistry,
        fs: any VirtualFileSystem,
        logger: Logger = Logger(channel: "terminal", sink: OSLogSink())
    ) {
        self.sessionID = sessionID
        self.workspaceID = workspaceID
        self.cwd = cwd
        self.env = env
        self.registry = registry
        self.fs = fs
        self.logger = logger
    }

    public func snapshotHistory() -> [String] { history }

    /// Executes a line and emits a stream of events. The stream finishes
    /// after an `.exit`, `.parseError`, or `.unknownCommand` event.
    public func execute(_ line: String) -> AsyncThrowingStream<TerminalEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task { [self] in
                await self.runOne(line: line, continuation: continuation)
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    private func runOne(
        line: String,
        continuation: AsyncThrowingStream<TerminalEvent, Error>.Continuation
    ) async {
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty {
            history.append(trimmed)
        }
        if trimmed.isEmpty {
            continuation.yield(.exit(0))
            continuation.finish()
            return
        }

        // Session-level intercepts that don't pass through the registry.
        if trimmed == "clear" {
            continuation.yield(.clear)
            continuation.yield(.exit(0))
            continuation.finish()
            return
        }
        if trimmed == "history" {
            for h in history.dropLast() { // exclude the "history" line itself
                continuation.yield(.stdout(h))
            }
            continuation.yield(.exit(0))
            continuation.finish()
            return
        }
        if trimmed.hasPrefix("cd ") || trimmed == "cd" {
            await handleCd(args: Array(trimmed.split(separator: " ").dropFirst()).map(String.init),
                           continuation: continuation)
            return
        }

        // Lex.
        let tokens: [Token]
        do {
            tokens = try lexer.tokenize(trimmed)
        } catch let err as LexError {
            continuation.yield(.parseError(
                message: err.localizedDescription,
                position: lexErrorPosition(err)
            ))
            continuation.yield(.exit(2))
            continuation.finish()
            return
        } catch {
            continuation.finish(throwing: error)
            return
        }

        // Parse.
        let pipeline: Pipeline
        do {
            pipeline = try parser.parse(tokens)
        } catch let err as ParseError {
            continuation.yield(.parseError(
                message: err.localizedDescription,
                position: parseErrorPosition(err)
            ))
            continuation.yield(.exit(2))
            continuation.finish()
            return
        } catch {
            continuation.finish(throwing: error)
            return
        }

        // Dispatch.
        let context = CommandContext(
            sessionID: sessionID,
            workspaceID: workspaceID,
            cwd: cwd,
            env: env,
            fs: fs,
            logger: logger
        )

        do {
            let output = try await registry.dispatch(pipeline: pipeline, context: context)
            for line in output.stdout { continuation.yield(.stdout(line)) }
            for line in output.stderr { continuation.yield(.stderr(line)) }
            continuation.yield(.exit(output.exitCode))
            continuation.finish()
        } catch let err as DispatchError {
            switch err {
            case .unknownCommand(let n):
                continuation.yield(.unknownCommand(n))
                continuation.yield(.exit(127))
            case .capabilityDenied(let cmd, let cap):
                continuation.yield(.stderr("\(cmd): permission denied (\(cap.rawValue))"))
                continuation.yield(.exit(126))
            }
            continuation.finish()
        } catch is CancellationError {
            continuation.yield(.stderr("cancelled"))
            continuation.yield(.exit(130))
            continuation.finish()
        } catch {
            continuation.yield(.stderr("error: \(error.localizedDescription)"))
            continuation.yield(.exit(1))
            continuation.finish()
        }
    }

    private func handleCd(
        args: [String],
        continuation: AsyncThrowingStream<TerminalEvent, Error>.Continuation
    ) async {
        if args.count > 1 {
            continuation.yield(.stderr("cd: too many arguments"))
            continuation.yield(.exit(2))
            continuation.finish()
            return
        }
        let target = args.first ?? ""
        let resolved: String
        do {
            if target.isEmpty || target == "/" {
                resolved = ""
            } else if target.hasPrefix("/") {
                resolved = try normalizeVirtualPath(target)
            } else {
                let combined = cwd.isEmpty ? target : cwd + "/" + target
                resolved = try normalizeVirtualPath(combined)
            }
        } catch {
            continuation.yield(.stderr("cd: \(error.localizedDescription)"))
            continuation.yield(.exit(1))
            continuation.finish()
            return
        }

        let isDir = await fs.isDirectory(at: resolved)
        if !resolved.isEmpty && !isDir {
            let exists = await fs.exists(at: resolved)
            continuation.yield(.stderr(
                exists ? "cd: not a directory: \(target)" : "cd: no such directory: \(target)"
            ))
            continuation.yield(.exit(1))
            continuation.finish()
            return
        }
        cwd = resolved
        continuation.yield(.exit(0))
        continuation.finish()
    }

    private func lexErrorPosition(_ err: LexError) -> Int? {
        switch err {
        case .unterminatedQuote(let p),
             .invalidEscape(let p),
             .backtickNotAllowed(let p),
             .dollarSubstitutionNotAllowed(let p):
            return p
        }
    }

    private func parseErrorPosition(_ err: ParseError) -> Int? {
        switch err {
        case .empty: return nil
        case .expectedCommandName(let p),
             .unexpectedPipe(let p),
             .unexpectedRedirect(let p),
             .redirectMissingTarget(let p),
             .redirectOnlyOnLast(let p):
            return p
        }
    }
}
