import Foundation

public enum TokenKind: Equatable, Sendable {
    /// A literal word (`ls`, `foo.txt`, `--flag`, `'a b'`).
    case word(String)
    /// `|`
    case pipe
    /// `>` (overwrite) or `>>` (append).
    case redirect(append: Bool)
}

public struct Token: Equatable, Sendable {
    public let kind: TokenKind
    /// Byte offset in the original line. Used for error messages.
    public let position: Int

    public init(kind: TokenKind, position: Int) {
        self.kind = kind
        self.position = position
    }
}

public enum LexError: Error, Equatable, Sendable, LocalizedError {
    case unterminatedQuote(position: Int)
    case invalidEscape(position: Int)
    case backtickNotAllowed(position: Int)
    case dollarSubstitutionNotAllowed(position: Int)

    public var errorDescription: String? {
        switch self {
        case .unterminatedQuote(let p):
            return "Unterminated quote at position \(p)"
        case .invalidEscape(let p):
            return "Invalid escape sequence at position \(p)"
        case .backtickNotAllowed(let p):
            return "Backtick command substitution is not supported (position \(p))"
        case .dollarSubstitutionNotAllowed(let p):
            return "$()/$VAR substitution is not supported (position \(p))"
        }
    }
}
