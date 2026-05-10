import XCTest
@testable import EditorKit

final class TextModelTests: XCTestCase {
    func testInitialText() {
        let m = TextModel("hello")
        XCTAssertEqual(m.text, "hello")
        XCTAssertEqual(m.length, 5)
        XCTAssertEqual(m.lineCount, 1)
    }

    func testInsert() {
        let m = TextModel("hello world")
        m.apply(.insert(at: 5, ", "))
        XCTAssertEqual(m.text, "hello,  world")
    }

    func testDelete() {
        let m = TextModel("hello world")
        m.apply(.delete(OffsetRange(start: 5, end: 6)))
        XCTAssertEqual(m.text, "helloworld")
    }

    func testReplace() {
        let m = TextModel("foo bar")
        m.apply(TextEdit(range: OffsetRange(start: 4, end: 7), replacement: "baz"))
        XCTAssertEqual(m.text, "foo baz")
    }

    func testMultipleEditsAppliedInRightOrder() {
        let m = TextModel("hello")
        m.apply([
            .insert(at: 0, "<"),
            .insert(at: 5, ">")
        ])
        XCTAssertEqual(m.text, "<hello>")
    }

    func testLineCount() {
        let m = TextModel("a\nb\nc")
        XCTAssertEqual(m.lineCount, 3)
        XCTAssertEqual(m.line(0), "a")
        XCTAssertEqual(m.line(1), "b")
        XCTAssertEqual(m.line(2), "c")
    }

    func testPointForOffset() {
        let m = TextModel("ab\ncd\nef")
        XCTAssertEqual(m.point(forOffset: 0), SourcePoint(line: 0, column: 0))
        XCTAssertEqual(m.point(forOffset: 2), SourcePoint(line: 0, column: 2))
        XCTAssertEqual(m.point(forOffset: 3), SourcePoint(line: 1, column: 0))
        XCTAssertEqual(m.point(forOffset: 5), SourcePoint(line: 1, column: 2))
        XCTAssertEqual(m.point(forOffset: 6), SourcePoint(line: 2, column: 0))
    }

    func testOffsetForPoint() {
        let m = TextModel("ab\ncd\nef")
        XCTAssertEqual(m.offset(forPoint: SourcePoint(line: 0, column: 0)), 0)
        XCTAssertEqual(m.offset(forPoint: SourcePoint(line: 1, column: 0)), 3)
        XCTAssertEqual(m.offset(forPoint: SourcePoint(line: 2, column: 1)), 7)
    }

    func testSubstring() {
        let m = TextModel("hello world")
        XCTAssertEqual(m.substring(OffsetRange(start: 0, end: 5)), "hello")
        XCTAssertEqual(m.substring(OffsetRange(start: 6, end: 11)), "world")
    }
}

final class EditorStateTests: XCTestCase {
    func testInitialParse() async {
        let state = await EditorState(
            path: "main.go",
            initial: "package main",
            parser: RegexGoParser()
        )
        let tree = await state.currentTree()
        XCTAssertEqual(tree.outline.first?.name, "main")
    }

    func testApplyEditBumpsVersion() async {
        let state = await EditorState(
            path: "main.go",
            initial: "package main\n",
            parser: RegexGoParser()
        )
        let v0 = await state.currentVersion()
        await state.apply(TextEdit(
            range: OffsetRange(start: 13, end: 13),
            replacement: "\nfunc Hello() {}"
        ))
        let v1 = await state.currentVersion()
        XCTAssertGreaterThan(v1, v0)
        let tree = await state.currentTree()
        XCTAssertTrue(tree.outline.contains { $0.name == "Hello" })
    }

    func testReplaceAll() async {
        let state = await EditorState(
            path: "main.go",
            initial: "",
            parser: RegexGoParser()
        )
        await state.replaceAll("package x\nfunc y() {}")
        let tree = await state.currentTree()
        XCTAssertTrue(tree.outline.contains { $0.name == "y" })
    }
}
