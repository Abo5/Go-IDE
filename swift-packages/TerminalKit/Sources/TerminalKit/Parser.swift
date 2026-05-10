import Foundation

public struct Redirect: Equatable, Sendable {
    public let target: String
    public let append: Bool

    public init(target: String, append: Bool) {
        self.target = target
        self.append = append
    }
}

public struct CommandInvocation: Equatable, Sendable {
    public let name: String
    public let args: [String]
    /// stdout redirect for *this* command. v1 only allows redirect on the
    /// last command in a pipeline; the parser enforces that.
    public let stdoutRedirect: Redirect?

    public init(name: String, args: [String], stdoutRedirect: Redirect? = nil) {
        self.name = name
        self.args = args
        self.stdoutRedirect = stdoutRedirect
    }
}

public struct Pipeline: Equatable, Sendable {
    public let commands: [CommandInvocation]
    public init(commands: [CommandInvocation]) { self.commands = commands }
}

public enum ParseError: Error, Equatable, Sendable, LocalizedError {
    case empty
    case expectedCommandName(position: Int)
    case unexpectedPipe(position: Int)
    case unexpectedRedirect(position: Int)
    case redirectMissingTarget(position: Int)
    case redirectOnlyOnLast(position: Int)

    public var errorDescription: String? {
        switch self {
        case .empty:
            return "Empty input"
        case .expectedCommandName(let p):
            return "Expected command name at position \(p)"
        case .unexpectedPipe(let p):
            return "Unexpected '|' at position \(p)"
        case .unexpectedRedirect(let p):
            return "Unexpected redirect at position \(p)"
        case .redirectMissingTarget(let p):
            return "Redirect missing target at position \(p)"
        case .redirectOnlyOnLast(let p):
            return "Redirect can only appear after the last command in a pipeline (position \(p))"
        }
    }
}

/// Builds a `Pipeline` AST from a flat token stream.
public struct Parser: Sendable {
    public init() {}

    public func parse(_ tokens: [Token]) throws -> Pipeline {
        if tokens.isEmpty {
            throw ParseError.empty
        }

        var commands: [CommandInvocation] = []
        var i = 0

        while i < tokens.count {
            let (cmd, next) = try parseCommand(tokens: tokens, from: i)
            commands.append(cmd)
            i = next

            // After a command we either see EOF or a pipe.
            if i < tokens.count {
                switch tokens[i].kind {
                case .pipe:
                    if cmd.stdoutRedirect != nil {
                        throw ParseError.redirectOnlyOnLast(position: tokens[i].position)
                    }
                    i += 1 // consume the pipe
                    if i >= tokens.count {
                        // Trailing pipe.
                        throw ParseError.expectedCommandName(position: tokens[i - 1].position)
                    }
                default:
                    throw ParseError.unexpectedRedirect(position: tokens[i].position)
                }
            }
        }

        return Pipeline(commands: commands)
    }

    private func parseCommand(
        tokens: [Token],
        from start: Int
    ) throws -> (CommandInvocation, Int) {
        var i = start

        // Command name must be a word.
        guard i < tokens.count else {
            throw ParseError.expectedCommandName(position: tokens.last?.position ?? 0)
        }
        let nameToken = tokens[i]
        guard case let .word(name) = nameToken.kind else {
            switch nameToken.kind {
            case .pipe:     throw ParseError.unexpectedPipe(position: nameToken.position)
            case .redirect: throw ParseError.unexpectedRedirect(position: nameToken.position)
            case .word:     throw ParseError.expectedCommandName(position: nameToken.position)
            }
        }
        i += 1

        var args: [String] = []
        var redirect: Redirect? = nil

        while i < tokens.count {
            let tok = tokens[i]
            switch tok.kind {
            case .word(let s):
                args.append(s)
                i += 1
            case .pipe:
                return (CommandInvocation(name: name, args: args, stdoutRedirect: redirect), i)
            case .redirect(let append):
                let redirectPos = tok.position
                i += 1
                guard i < tokens.count else {
                    throw ParseError.redirectMissingTarget(position: redirectPos)
                }
                guard case let .word(target) = tokens[i].kind else {
                    throw ParseError.redirectMissingTarget(position: redirectPos)
                }
                redirect = Redirect(target: target, append: append)
                i += 1
                // After redirect, only end-of-input is valid for v1.
                if i < tokens.count {
                    throw ParseError.unexpectedRedirect(position: tokens[i].position)
                }
            }
        }

        return (CommandInvocation(name: name, args: args, stdoutRedirect: redirect), i)
    }
}
