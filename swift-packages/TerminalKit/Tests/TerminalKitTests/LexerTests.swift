import XCTest
@testable import TerminalKit

final class LexerTests: XCTestCase {
    private let lexer = Lexer()

    func testSimpleWords() throws {
        let tokens = try lexer.tokenize("ls foo bar")
        XCTAssertEqual(tokens.map(\.kind), [
            .word("ls"), .word("foo"), .word("bar")
        ])
    }

    func testSingleQuotedPreservesSpaces() throws {
        let tokens = try lexer.tokenize("echo 'hello world'")
        XCTAssertEqual(tokens.map(\.kind), [
            .word("echo"), .word("hello world")
        ])
    }

    func testDoubleQuotedHandlesEscapes() throws {
        let tokens = try lexer.tokenize(#"echo "line\nbreak""#)
        XCTAssertEqual(tokens.map(\.kind), [
            .word("echo"), .word("line\nbreak")
        ])
    }

    func testPipeAndRedirect() throws {
        let tokens = try lexer.tokenize("cat a.txt | echo > out.txt")
        XCTAssertEqual(tokens.map(\.kind), [
            .word("cat"), .word("a.txt"),
            .pipe,
            .word("echo"),
            .redirect(append: false), .word("out.txt")
        ])
    }

    func testAppendRedirect() throws {
        let tokens = try lexer.tokenize("echo hi >> log.txt")
        XCTAssertEqual(tokens.map(\.kind), [
            .word("echo"), .word("hi"),
            .redirect(append: true), .word("log.txt")
        ])
    }

    func testRejectsBackticks() {
        XCTAssertThrowsError(try lexer.tokenize("echo `whoami`")) { error in
            guard case LexError.backtickNotAllowed = error else {
                return XCTFail("expected backtickNotAllowed, got \(error)")
            }
        }
    }

    func testRejectsDollarSubstitution() {
        XCTAssertThrowsError(try lexer.tokenize("echo $HOME")) { error in
            guard case LexError.dollarSubstitutionNotAllowed = error else {
                return XCTFail("expected dollarSubstitutionNotAllowed, got \(error)")
            }
        }
    }

    func testRejectsUnterminatedQuote() {
        XCTAssertThrowsError(try lexer.tokenize("echo 'hi")) { error in
            guard case LexError.unterminatedQuote = error else {
                return XCTFail("expected unterminatedQuote, got \(error)")
            }
        }
    }

    func testEmptyInput() throws {
        let tokens = try lexer.tokenize("   ")
        XCTAssertTrue(tokens.isEmpty)
    }

    func testEscapeOutsideQuotes() throws {
        let tokens = try lexer.tokenize(#"echo a\ b"#)
        XCTAssertEqual(tokens.map(\.kind), [.word("echo"), .word("a b")])
    }
}
