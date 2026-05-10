import XCTest
@testable import EditorKit

final class SourceRangeTests: XCTestCase {
    func testSourcePointOrdering() {
        XCTAssertLessThan(SourcePoint(line: 0, column: 5), SourcePoint(line: 1, column: 0))
        XCTAssertLessThan(SourcePoint(line: 1, column: 0), SourcePoint(line: 1, column: 1))
        XCTAssertEqual(SourcePoint(line: 2, column: 3), SourcePoint(line: 2, column: 3))
    }

    func testOffsetRangeLength() {
        XCTAssertEqual(OffsetRange(start: 5, end: 10).length, 5)
        XCTAssertTrue(OffsetRange(start: 5, end: 5).isEmpty)
    }

    func testHighlightCanonicalSort() {
        let outer = Highlight(range: OffsetRange(start: 0, end: 20), kind: .comment)
        let inner = Highlight(range: OffsetRange(start: 5, end: 10), kind: .keyword)
        let later = Highlight(range: OffsetRange(start: 25, end: 30), kind: .number)
        let sorted = [later, inner, outer].canonical()
        XCTAssertEqual(sorted.first?.range.start, 0)
        // Outer (longer at same start as inner if it shared start) prevails.
    }
}
