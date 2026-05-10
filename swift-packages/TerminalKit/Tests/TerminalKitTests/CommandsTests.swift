import XCTest
import Core
@testable import TerminalKit

private func makeContext(
    cwd: String = "",
    fs: any VirtualFileSystem
) -> CommandContext {
    CommandContext(
        sessionID: "test-session",
        workspaceID: "ws-1",
        cwd: cwd,
        env: [:],
        fs: fs,
        logger: Logger(channel: "test", sink: OSLogSink())
    )
}

final class PwdCommandTests: XCTestCase {
    func testRootCwd() async throws {
        let cmd = PwdCommand()
        let ctx = makeContext(fs: InMemoryVFS())
        let out = try await cmd.run(args: [], stdin: [], context: ctx)
        XCTAssertEqual(out.stdout, ["/"])
        XCTAssertEqual(out.exitCode, 0)
    }

    func testNestedCwd() async throws {
        let cmd = PwdCommand()
        let ctx = makeContext(cwd: "src/main", fs: InMemoryVFS())
        let out = try await cmd.run(args: [], stdin: [], context: ctx)
        XCTAssertEqual(out.stdout, ["/src/main"])
    }

    func testRejectsArgs() async throws {
        let cmd = PwdCommand()
        let ctx = makeContext(fs: InMemoryVFS())
        let out = try await cmd.run(args: ["surprise"], stdin: [], context: ctx)
        XCTAssertEqual(out.exitCode, 2)
        XCTAssertFalse(out.stderr.isEmpty)
    }
}

final class EchoCommandTests: XCTestCase {
    func testJoinsArgs() async throws {
        let cmd = EchoCommand()
        let ctx = makeContext(fs: InMemoryVFS())
        let out = try await cmd.run(args: ["a", "b", "c"], stdin: [], context: ctx)
        XCTAssertEqual(out.stdout, ["a b c"])
    }

    func testNoArgsEmitsEmptyLine() async throws {
        let cmd = EchoCommand()
        let ctx = makeContext(fs: InMemoryVFS())
        let out = try await cmd.run(args: [], stdin: [], context: ctx)
        XCTAssertEqual(out.stdout, [""])
    }

    func testDashNSuppressesNewline() async throws {
        let cmd = EchoCommand()
        let ctx = makeContext(fs: InMemoryVFS())
        let out = try await cmd.run(args: ["-n"], stdin: [], context: ctx)
        XCTAssertEqual(out.stdout, [])
    }
}

final class LsCommandTests: XCTestCase {
    func testListsRoot() async throws {
        let fs = InMemoryVFS(seed: [
            "a.txt": Data("x".utf8),
            "b.txt": Data("y".utf8)
        ])
        let cmd = LsCommand()
        let ctx = makeContext(fs: fs)
        let out = try await cmd.run(args: [], stdin: [], context: ctx)
        XCTAssertEqual(out.exitCode, 0)
        XCTAssertEqual(out.stdout.sorted(), ["a.txt", "b.txt"])
    }

    func testLsLongFormat() async throws {
        let fs = InMemoryVFS(seed: ["a.txt": Data("hi".utf8)])
        let cmd = LsCommand()
        let ctx = makeContext(fs: fs)
        let out = try await cmd.run(args: ["-l"], stdin: [], context: ctx)
        XCTAssertEqual(out.exitCode, 0)
        XCTAssertEqual(out.stdout.count, 1)
        XCTAssertTrue(out.stdout[0].contains("a.txt"))
        XCTAssertTrue(out.stdout[0].contains("2"))  // size = 2 bytes
    }

    func testLsMissingDir() async throws {
        let fs = InMemoryVFS()
        let cmd = LsCommand()
        let ctx = makeContext(fs: fs)
        let out = try await cmd.run(args: ["nope"], stdin: [], context: ctx)
        XCTAssertEqual(out.exitCode, 1)
        XCTAssertFalse(out.stderr.isEmpty)
    }

    func testLsRejectsUnknownFlag() async throws {
        let fs = InMemoryVFS()
        let cmd = LsCommand()
        let ctx = makeContext(fs: fs)
        let out = try await cmd.run(args: ["-Z"], stdin: [], context: ctx)
        XCTAssertEqual(out.exitCode, 2)
    }
}

final class CatCommandTests: XCTestCase {
    func testReadsFile() async throws {
        let fs = InMemoryVFS(seed: ["greeting.txt": Data("hello\nworld".utf8)])
        let cmd = CatCommand()
        let ctx = makeContext(fs: fs)
        let out = try await cmd.run(args: ["greeting.txt"], stdin: [], context: ctx)
        XCTAssertEqual(out.stdout, ["hello", "world"])
        XCTAssertEqual(out.exitCode, 0)
    }

    func testPassesStdinThroughWithoutArgs() async throws {
        let fs = InMemoryVFS()
        let cmd = CatCommand()
        let ctx = makeContext(fs: fs)
        let out = try await cmd.run(args: [], stdin: ["one", "two"], context: ctx)
        XCTAssertEqual(out.stdout, ["one", "two"])
    }

    func testMissingFile() async throws {
        let fs = InMemoryVFS()
        let cmd = CatCommand()
        let ctx = makeContext(fs: fs)
        let out = try await cmd.run(args: ["nope.txt"], stdin: [], context: ctx)
        XCTAssertEqual(out.exitCode, 1)
        XCTAssertFalse(out.stderr.isEmpty)
    }
}
