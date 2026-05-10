import Foundation

/// Represents a contiguous edit applied to the text. UTF-16 offsets,
/// matching iOS NSTextStorage and what tree-sitter expects.
public struct TextEdit: Hashable, Sendable {
    public let range: OffsetRange
    public let replacement: String

    public init(range: OffsetRange, replacement: String) {
        self.range = range
        self.replacement = replacement
    }

    public static func insert(at: Int, _ text: String) -> TextEdit {
        TextEdit(range: OffsetRange(start: at, end: at), replacement: text)
    }

    public static func delete(_ range: OffsetRange) -> TextEdit {
        TextEdit(range: range, replacement: "")
    }
}

/// Mutable line-indexed text. Offsets and line/column lookups are O(log N)
/// after a build; v1 builds the index lazily on each apply because
/// editor sessions on iPhone are short and re-indexing 50KB takes <1ms.
public final class TextModel: @unchecked Sendable {
    private var content: [UInt16]
    /// `lineStart[i]` is the UTF-16 offset of the first code unit on line i.
    /// Always contains `[0]` at minimum.
    private var lineStart: [Int]

    public init(_ initial: String = "") {
        let units = Array(initial.utf16)
        self.content = units
        self.lineStart = TextModel.computeLineStarts(units)
    }

    public var text: String {
        String(decoding: content, as: UTF16.self)
    }

    public var length: Int { content.count }
    public var lineCount: Int { lineStart.count }

    public func apply(_ edit: TextEdit) {
        let r = edit.range
        precondition(r.start >= 0 && r.end <= content.count, "edit out of bounds")
        let replacement = Array(edit.replacement.utf16)
        content.replaceSubrange(r.start..<r.end, with: replacement)
        lineStart = TextModel.computeLineStarts(content)
    }

    public func apply(_ edits: [TextEdit]) {
        // Apply right-to-left so earlier offsets stay valid.
        let sorted = edits.sorted { $0.range.start > $1.range.start }
        for e in sorted { apply(e) }
    }

    public func substring(_ range: OffsetRange) -> String {
        let s = max(0, range.start)
        let e = min(content.count, range.end)
        guard e > s else { return "" }
        return String(decoding: content[s..<e], as: UTF16.self)
    }

    public func line(_ index: Int) -> String {
        precondition(index >= 0 && index < lineStart.count, "line out of bounds")
        let start = lineStart[index]
        let end = index + 1 < lineStart.count ? lineStart[index + 1] - 1 /* drop newline */ : content.count
        return String(decoding: content[start..<end], as: UTF16.self)
    }

    public func point(forOffset offset: Int) -> SourcePoint {
        precondition(offset >= 0 && offset <= content.count, "offset out of bounds")
        // Binary search the lineStart array.
        var lo = 0, hi = lineStart.count - 1
        while lo < hi {
            let mid = (lo + hi + 1) / 2
            if lineStart[mid] <= offset { lo = mid } else { hi = mid - 1 }
        }
        return SourcePoint(line: lo, column: offset - lineStart[lo])
    }

    public func offset(forPoint point: SourcePoint) -> Int {
        precondition(point.line >= 0 && point.line < lineStart.count, "line out of bounds")
        let lineEndOffset = point.line + 1 < lineStart.count
            ? lineStart[point.line + 1] - 1
            : content.count
        return min(lineStart[point.line] + point.column, lineEndOffset)
    }

    private static func computeLineStarts(_ units: [UInt16]) -> [Int] {
        var starts = [0]
        for i in 0..<units.count {
            // ASCII '\n' is 0x000A; we ignore CRLF for now (gofmt normalizes).
            if units[i] == 0x000A {
                starts.append(i + 1)
            }
        }
        return starts
    }
}
