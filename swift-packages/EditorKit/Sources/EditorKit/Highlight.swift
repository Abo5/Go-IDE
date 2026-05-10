import Foundation

/// Semantic class assigned to a token. UI maps these to colors via a theme.
/// Names mirror common LSP/tree-sitter conventions so themes are portable.
public enum HighlightKind: String, Sendable, CaseIterable {
    case keyword            // `func`, `package`, `if`, …
    case type               // declared types, builtin types
    case function           // function declarations + calls
    case variable           // identifiers
    case constant           // const-declared, true/false/nil
    case string             // "…" and `…`
    case stringEscape       // \n, \t, …
    case number             // 42, 3.14
    case comment            // // …, /* … */
    case operatorSymbol     // +, -, ==, …
    case punctuation        // {}, (), [], ;, ,
    case attribute          // // +build tags, struct tags
}

public struct Highlight: Hashable, Sendable {
    public let range: OffsetRange
    public let kind: HighlightKind

    public init(range: OffsetRange, kind: HighlightKind) {
        self.range = range
        self.kind = kind
    }
}

public extension Array where Element == Highlight {
    /// Sort by start ascending; on ties, longer ranges first (so an outer
    /// span renders behind tighter spans). UI may flatten using its own
    /// strategy.
    func canonical() -> [Highlight] {
        sorted { lhs, rhs in
            if lhs.range.start != rhs.range.start { return lhs.range.start < rhs.range.start }
            return lhs.range.length > rhs.range.length
        }
    }
}
