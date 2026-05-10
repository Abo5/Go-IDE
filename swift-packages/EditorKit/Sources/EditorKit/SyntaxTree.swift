import Foundation

/// Opaque container for a parser's analysis result. Different backends
/// (regex, tree-sitter) populate this differently but the public surface
/// the editor relies on stays stable.
public struct SyntaxTree: Sendable {
    public let highlights: [Highlight]
    public let outline: [OutlineSymbol]
    public let diagnostics: [SyntaxDiagnostic]
    public let language: String

    public init(
        highlights: [Highlight] = [],
        outline: [OutlineSymbol] = [],
        diagnostics: [SyntaxDiagnostic] = [],
        language: String
    ) {
        self.highlights = highlights
        self.outline = outline
        self.diagnostics = diagnostics
        self.language = language
    }
}

public struct SyntaxDiagnostic: Hashable, Sendable {
    public enum Severity: String, Sendable { case error, warning, info, hint }
    public let range: OffsetRange
    public let severity: Severity
    public let message: String
    public init(range: OffsetRange, severity: Severity, message: String) {
        self.range = range
        self.severity = severity
        self.message = message
    }
}

/// A parser turns source text into a SyntaxTree. Implementations may be
/// pure (regex) or stateful (tree-sitter incremental). The public surface
/// is intentionally simple; incremental parsing lives behind the
/// implementation when supported.
public protocol SyntaxParser: Sendable {
    var language: String { get }
    func parse(_ source: String) async -> SyntaxTree
}
