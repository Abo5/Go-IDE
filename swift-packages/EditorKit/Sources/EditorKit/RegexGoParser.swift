import Foundation

/// Regex-based Go parser. Tactical implementation until tree-sitter-go
/// is integrated (see ADR-0004). Good enough for highlighting, outline,
/// and a few common diagnostics. Not a substitute for `gopls` semantic
/// analysis.
///
/// Strategy: a sequence of passes, each emitting highlights for a token
/// class and "masking" the matched ranges so later passes don't double-
/// count. Offsets stay valid because masking preserves length.
public struct RegexGoParser: SyntaxParser {
    public let language = "go"
    public init() {}

    public func parse(_ source: String) async -> SyntaxTree {
        var working = Array(source.utf16)
        var highlights: [Highlight] = []

        // 1. Block comments first (can span lines and contain "// foo").
        applyRegex(
            #"/\*[\s\S]*?\*/"#,
            in: source,
            kind: .comment,
            into: &highlights,
            mask: &working
        )
        // 2. Line comments.
        applyRegex(
            #"//[^\n]*"#,
            in: source,
            kind: .comment,
            into: &highlights,
            mask: &working
        )
        // 3. Raw string literals (backticks).
        applyRegex(
            "`[^`]*`",
            in: source,
            kind: .string,
            into: &highlights,
            mask: &working
        )
        // 4. Double-quoted strings (with escapes).
        applyRegex(
            #""(?:\\.|[^"\\\n])*""#,
            in: source,
            kind: .string,
            into: &highlights,
            mask: &working
        )
        // 5. Rune literals.
        applyRegex(
            #"'(?:\\.|[^'\\\n])*'"#,
            in: source,
            kind: .string,
            into: &highlights,
            mask: &working
        )
        // 6. Numbers.
        applyRegex(
            #"\b(?:0[xX][0-9A-Fa-f_]+|0[oO][0-7_]+|0[bB][01_]+|[0-9][0-9_]*(?:\.[0-9_]*)?(?:[eE][+-]?[0-9_]+)?)\b"#,
            in: maskedString(working),
            kind: .number,
            into: &highlights,
            mask: &working
        )
        // 7. Keywords + builtin types.
        for kw in goKeywords {
            applyRegex(
                "\\b\(kw)\\b",
                in: maskedString(working),
                kind: .keyword,
                into: &highlights,
                mask: &working
            )
        }
        for ty in goBuiltinTypes {
            applyRegex(
                "\\b\(ty)\\b",
                in: maskedString(working),
                kind: .type,
                into: &highlights,
                mask: &working
            )
        }
        // 8. Operators / punctuation. Keep this last; emit but don't mask
        //    (later passes don't depend on these).
        emitRegex(
            #"[{}()\[\];,]"#,
            in: maskedString(working),
            kind: .punctuation,
            into: &highlights
        )
        emitRegex(
            #"==|!=|<=|>=|&&|\|\||<<|>>|:=|->|\.\.\.|[+\-*/%<>=!&|^~]"#,
            in: maskedString(working),
            kind: .operatorSymbol,
            into: &highlights
        )

        let outline = extractOutline(source: source)
        let diagnostics = simpleDiagnostics(source: source)
        return SyntaxTree(
            highlights: highlights.canonical(),
            outline: outline,
            diagnostics: diagnostics,
            language: language
        )
    }

    // MARK: - Helpers

    /// Builds a String from a UTF-16 mask buffer. We treat masked positions
    /// as ASCII spaces (0x20) so regex word boundaries still work.
    private func maskedString(_ buffer: [UInt16]) -> String {
        return String(decoding: buffer, as: UTF16.self)
    }

    private func applyRegex(
        _ pattern: String,
        in source: String,
        kind: HighlightKind,
        into highlights: inout [Highlight],
        mask: inout [UInt16]
    ) {
        guard let re = try? NSRegularExpression(pattern: pattern, options: []) else { return }
        let range = NSRange(location: 0, length: (source as NSString).length)
        let matches = re.matches(in: source, options: [], range: range)
        for m in matches {
            let r = OffsetRange(start: m.range.location, end: m.range.location + m.range.length)
            highlights.append(Highlight(range: r, kind: kind))
            // Mask: replace covered code units with space.
            for i in r.start..<r.end where i < mask.count {
                mask[i] = 0x20
            }
        }
    }

    private func emitRegex(
        _ pattern: String,
        in source: String,
        kind: HighlightKind,
        into highlights: inout [Highlight]
    ) {
        guard let re = try? NSRegularExpression(pattern: pattern, options: []) else { return }
        let range = NSRange(location: 0, length: (source as NSString).length)
        let matches = re.matches(in: source, options: [], range: range)
        for m in matches {
            let r = OffsetRange(start: m.range.location, end: m.range.location + m.range.length)
            highlights.append(Highlight(range: r, kind: kind))
        }
    }

    private func extractOutline(source: String) -> [OutlineSymbol] {
        var symbols: [OutlineSymbol] = []
        let nsSource = source as NSString
        let fullRange = NSRange(location: 0, length: nsSource.length)

        // package <name>
        if let re = try? NSRegularExpression(
            pattern: #"^\s*package\s+([A-Za-z_][A-Za-z0-9_]*)"#,
            options: [.anchorsMatchLines]
        ) {
            re.enumerateMatches(in: source, options: [], range: fullRange) { match, _, _ in
                guard let m = match, m.numberOfRanges >= 2 else { return }
                let nameRange = m.range(at: 1)
                let name = nsSource.substring(with: nameRange)
                symbols.append(OutlineSymbol(
                    name: name,
                    kind: .package,
                    range: OffsetRange(start: m.range.location, end: m.range.location + m.range.length),
                    nameRange: OffsetRange(start: nameRange.location, end: nameRange.location + nameRange.length)
                ))
            }
        }

        // func [(recv Type)] Name(args) ...
        let funcPattern =
            #"^\s*func\s+(?:\(\s*\w+\s+\*?(\w+)\s*\)\s+)?(\w+)\s*\("#
        if let re = try? NSRegularExpression(
            pattern: funcPattern,
            options: [.anchorsMatchLines]
        ) {
            re.enumerateMatches(in: source, options: [], range: fullRange) { match, _, _ in
                guard let m = match, m.numberOfRanges >= 3 else { return }
                let receiverRange = m.range(at: 1)
                let nameRange = m.range(at: 2)
                let receiver = receiverRange.location == NSNotFound
                    ? nil : nsSource.substring(with: receiverRange)
                let name = nsSource.substring(with: nameRange)
                symbols.append(OutlineSymbol(
                    name: name,
                    kind: receiver == nil ? .function : .method,
                    range: OffsetRange(start: m.range.location, end: m.range.location + m.range.length),
                    nameRange: OffsetRange(start: nameRange.location, end: nameRange.location + nameRange.length),
                    receiver: receiver
                ))
            }
        }

        // type Name struct|interface|=...
        let typePattern =
            #"^\s*type\s+(\w+)\s+(struct|interface|=)"#
        if let re = try? NSRegularExpression(
            pattern: typePattern,
            options: [.anchorsMatchLines]
        ) {
            re.enumerateMatches(in: source, options: [], range: fullRange) { match, _, _ in
                guard let m = match, m.numberOfRanges >= 3 else { return }
                let nameRange = m.range(at: 1)
                let kindRange = m.range(at: 2)
                let name = nsSource.substring(with: nameRange)
                let kindWord = nsSource.substring(with: kindRange)
                let kind: OutlineSymbolKind
                switch kindWord {
                case "struct":     kind = .typeStruct
                case "interface":  kind = .typeInterface
                default:           kind = .typeAlias
                }
                symbols.append(OutlineSymbol(
                    name: name,
                    kind: kind,
                    range: OffsetRange(start: m.range.location, end: m.range.location + m.range.length),
                    nameRange: OffsetRange(start: nameRange.location, end: nameRange.location + nameRange.length)
                ))
            }
        }

        return symbols.sorted { $0.range.start < $1.range.start }
    }

    /// Cheap diagnostics. Real semantic analysis runs in the cloud LSP.
    private func simpleDiagnostics(source: String) -> [SyntaxDiagnostic] {
        var out: [SyntaxDiagnostic] = []

        // Unbalanced brace count is a frequent source of "what just happened?"
        // moments — emit a hint when totals don't match.
        let opens = source.filter { $0 == "{" }.count
        let closes = source.filter { $0 == "}" }.count
        if opens != closes {
            let len = (source as NSString).length
            out.append(SyntaxDiagnostic(
                range: OffsetRange(start: max(0, len - 1), end: len),
                severity: .warning,
                message: "Unbalanced braces: \(opens) opening vs \(closes) closing"
            ))
        }

        // Tab/space mix on the same line is a `gofmt` correctness issue.
        let lines = source.components(separatedBy: "\n")
        var offset = 0
        for line in lines {
            if line.contains("\t ") || line.contains(" \t") {
                let lineLen = (line as NSString).length
                out.append(SyntaxDiagnostic(
                    range: OffsetRange(start: offset, end: offset + lineLen),
                    severity: .info,
                    message: "Mixed tabs and spaces on this line — gofmt will rewrite"
                ))
            }
            offset += (line as NSString).length + 1
        }
        return out
    }
}

private let goKeywords: [String] = [
    "break", "case", "chan", "const", "continue", "default", "defer", "else",
    "fallthrough", "for", "func", "go", "goto", "if", "import", "interface",
    "map", "package", "range", "return", "select", "struct", "switch", "type",
    "var", "true", "false", "nil", "iota"
]

private let goBuiltinTypes: [String] = [
    "any", "bool", "byte", "complex64", "complex128", "error", "float32",
    "float64", "int", "int8", "int16", "int32", "int64", "rune", "string",
    "uint", "uint8", "uint16", "uint32", "uint64", "uintptr"
]
