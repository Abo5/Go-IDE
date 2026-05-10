import XCTest
@testable import TerminalKit

final class ParserTests: XCTestCase {
    private let lexer = Lexer()
    private let parser = Parser()

    private func parse(_ line: String) throws -> Pipeline {
        try parser.parse(try lexer.tokenize(line))
    }

    func testSimpleCommand() throws {
        let p = try parse("ls -la foo")
        XCTAssertEqual(p.commands.count, 1)
        XCTAssertEqual(p.commands[0].name, "ls")
        XCTAssertEqual(p.commands[0].args, ["-la", "foo"])
        XCTAssertNil(p.commands[0].stdoutRedirect)
    }

    func testPipeline() throws {
        let p = try parse("ls | cat")
        XCTAssertEqual(p.commands.count, 2)
        XCTAssertEqual(p.commands[0].name, "ls")
        XCTAssertEqual(p.commands[1].name, "cat")
    }

    func testRedirectOnLast() throws {
        let p = try parse("echo hi > out.txt")
        XCTAssertEqual(p.commands.count, 1)
        XCTAssertEqual(p.commands[0].stdoutRedirect, Redirect(target: "out.txt", append: false))
    }

    func testRedirectAppend() throws {
        let p = try parse("echo hi >> log.txt")
        XCTAssertEqual(p.commands[0].stdoutRedirect, Redirect(target: "log.txt", append: true))
    }

    func testEmpty() {
        XCTAssertThrowsError(try parser.parse([])) { error in
            guard case ParseError.empty = error else { return XCTFail("\(error)") }
        }
    }

    func testTrailingPipe() {
        XCTAssertThrowsError(try parse("ls |")) { error in
            guard case ParseError.expectedCommandName = error else { return XCTFail("\(error)") }
        }
    }

    func testRedirectMissingTarget() {
        XCTAssertThrowsError(try parse("echo >")) { error in
            guard case ParseError.redirectMissingTarget = error else { return XCTFail("\(error)") }
        }
    }

    func testRedirectInMiddleOfPipelineRejected() {
        // `echo > out | cat` — redirect on first cmd then a pipe is rejected
        XCTAssertThrowsError(try parse("echo > out | cat")) { error in
            // Parser sees redirect, expects EOF; pipe is the next token.
            guard case ParseError.unexpectedRedirect = error else {
                // Some implementations might raise different error; either is fine
                // as long as it errors.
                return XCTFail("expected redirect error, got \(error)")
            }
        }
    }

    func testWordAfterRedirect() {
        XCTAssertThrowsError(try parse("echo hi > out extra")) { error in
            guard case ParseError.unexpectedRedirect = error else { return XCTFail("\(error)") }
        }
    }
}
