import Foundation

/// A position in source: 0-based line, 0-based column (UTF-16 code units).
/// We use UTF-16 columns because UITextView/NSTextStorage use them; this
/// keeps highlight ranges directly assignable to attributed strings.
public struct SourcePoint: Hashable, Sendable, Comparable {
    public let line: Int
    public let column: Int

    public init(line: Int, column: Int) {
        self.line = line
        self.column = column
    }

    public static func < (lhs: SourcePoint, rhs: SourcePoint) -> Bool {
        if lhs.line != rhs.line { return lhs.line < rhs.line }
        return lhs.column < rhs.column
    }
}

public struct SourceRange: Hashable, Sendable {
    public let start: SourcePoint
    public let end: SourcePoint

    public init(start: SourcePoint, end: SourcePoint) {
        self.start = start
        self.end = end
    }

    public var isEmpty: Bool { start == end }
}

/// A flat byte/char offset range. Cheaper to work with than SourcePoint when
/// you already have a flat string.
public struct OffsetRange: Hashable, Sendable {
    public let start: Int
    public let end: Int  // exclusive

    public init(start: Int, end: Int) {
        precondition(start <= end, "start must be ≤ end")
        self.start = start
        self.end = end
    }

    public var length: Int { end - start }
    public var isEmpty: Bool { start == end }
}
