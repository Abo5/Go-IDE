import XCTest
@testable import EditorKit

final class RegexGoParserTests: XCTestCase {
    private let parser = RegexGoParser()

    func testHighlightsKeywords() async {
        let tree = await parser.parse("package main\nfunc Hello() {}")
        let kinds = Set(tree.highlights.map(\.kind))
        XCTAssertTrue(kinds.contains(.keyword))
    }

    func testHighlightsStrings() async {
        let tree = await parser.parse(#"package main; var s = "hello""#)
        let stringRanges = tree.highlights.filter { $0.kind == .string }
        XCTAssertFalse(stringRanges.isEmpty)
    }

    func testHighlightsLineComments() async {
        let tree = await parser.parse("// a comment\nfunc f() {}")
        let comments = tree.highlights.filter { $0.kind == .comment }
        XCTAssertFalse(comments.isEmpty)
    }

    func testHighlightsBlockComments() async {
        let tree = await parser.parse("/* multi\nline */ func f() {}")
        let comments = tree.highlights.filter { $0.kind == .comment }
        XCTAssertFalse(comments.isEmpty)
    }

    func testHighlightsNumbers() async {
        let tree = await parser.parse("var x = 42; var y = 3.14; var z = 0xFF")
        let numbers = tree.highlights.filter { $0.kind == .number }
        XCTAssertGreaterThanOrEqual(numbers.count, 3)
    }

    func testKeywordsInsideStringNotHighlighted() async {
        let tree = await parser.parse(#"var x = "func not a keyword""#)
        let strings = tree.highlights.filter { $0.kind == .string }
        XCTAssertEqual(strings.count, 1)
        // "func" inside the string must not be a keyword highlight.
        let keywordHits = tree.highlights.filter { $0.kind == .keyword }
        for kw in keywordHits {
            // Should never overlap the string range.
            for s in strings {
                XCTAssertFalse(
                    kw.range.start >= s.range.start && kw.range.end <= s.range.end,
                    "keyword overlaps string"
                )
            }
        }
    }

    func testOutlineExtractsFunctionAndType() async {
        let src = """
        package demo

        type Foo struct {
            X int
        }

        type Bar interface {
            Do() error
        }

        func Hello() {}

        func (f *Foo) String() string { return "" }
        """
        let tree = await parser.parse(src)
        let names = Set(tree.outline.map(\.name))
        XCTAssertTrue(names.contains("Foo"))
        XCTAssertTrue(names.contains("Bar"))
        XCTAssertTrue(names.contains("Hello"))
        XCTAssertTrue(names.contains("String"))
        let stringSym = tree.outline.first { $0.name == "String" }
        XCTAssertEqual(stringSym?.kind, .method)
        XCTAssertEqual(stringSym?.receiver, "Foo")
        let helloSym = tree.outline.first { $0.name == "Hello" }
        XCTAssertEqual(helloSym?.kind, .function)
    }

    func testOutlineCapturesPackage() async {
        let tree = await parser.parse("package mylib\n")
        let pkg = tree.outline.first { $0.kind == .package }
        XCTAssertEqual(pkg?.name, "mylib")
    }

    func testDiagnosticsForUnbalancedBraces() async {
        let tree = await parser.parse("func f() { if true {")
        let warns = tree.diagnostics.filter { $0.severity == .warning }
        XCTAssertFalse(warns.isEmpty)
    }

    func testDiagnosticsForMixedTabsAndSpaces() async {
        let tree = await parser.parse("func f() {\n\t  return\n}")
        let infos = tree.diagnostics.filter { $0.severity == .info }
        XCTAssertFalse(infos.isEmpty)
    }
}
