import XCTest
import Core
@testable import TerminalKit

private func collect(
    _ stream: AsyncThrowingStream<TerminalEvent, Error>
) async throws -> [TerminalEvent] {
    var events: [TerminalEvent] = []
    for try await e in stream { events.append(e) }
    return events
}

private extension Array where Element == TerminalEvent {
    var stdoutLines: [String] {
        compactMap { e in
            if case .stdout(let s) = e { return s }
            return nil
        }
    }
    var stderrLines: [String] {
        compactMap { e in
            if case .stderr(let s) = e { return s }
            return nil
        }
    }
    var lastExit: Int32? {
        for e in reversed() {
            if case .exit(let c) = e { return c }
        }
        return nil
    }
}

final class TerminalSessionTests: XCTestCase {
    private func makeSession(
        fs: any VirtualFileSystem = InMemoryVFS()
    ) async throws -> TerminalSession {
        let registry = CommandRegistry()
        try await registry.registerAll(Builtins.all())
        return TerminalSession(
            sessionID: "s",
            workspaceID: "ws",
            registry: registry,
            fs: fs
        )
    }

    func testEchoProducesStdout() async throws {
        let session = try await makeSession()
        let events = try await collect(await session.execute("echo hello world"))
        XCTAssertEqual(events.stdoutLines, ["hello world"])
        XCTAssertEqual(events.lastExit, 0)
    }

    func testUnknownCommandEvent() async throws {
        let session = try await makeSession()
        let events = try await collect(await session.execute("no-such-thing"))
        XCTAssertTrue(events.contains(.unknownCommand("no-such-thing")))
        XCTAssertEqual(events.lastExit, 127)
    }

    func testParseError() async throws {
        let session = try await makeSession()
        let events = try await collect(await session.execute("echo `whoami`"))
        XCTAssertTrue(events.contains(where: {
            if case .parseError = $0 { return true } else { return false }
        }))
        XCTAssertEqual(events.lastExit, 2)
    }

    func testHistoryAccumulates() async throws {
        let session = try await makeSession()
        _ = try await collect(await session.execute("echo one"))
        _ = try await collect(await session.execute("echo two"))
        let h = await session.snapshotHistory()
        XCTAssertEqual(h, ["echo one", "echo two"])
    }

    func testHistoryCommandPrintsPriorEntries() async throws {
        let session = try await makeSession()
        _ = try await collect(await session.execute("echo one"))
        _ = try await collect(await session.execute("echo two"))
        let events = try await collect(await session.execute("history"))
        XCTAssertEqual(events.stdoutLines, ["echo one", "echo two"])
    }

    func testClearEventEmitted() async throws {
        let session = try await makeSession()
        let events = try await collect(await session.execute("clear"))
        XCTAssertTrue(events.contains(.clear))
        XCTAssertEqual(events.lastExit, 0)
    }

    func testCdAdvancesCwd() async throws {
        let fs = InMemoryVFS()
        try await fs.createDirectory(at: "src")
        let session = try await makeSession(fs: fs)
        _ = try await collect(await session.execute("cd src"))
        let events = try await collect(await session.execute("pwd"))
        XCTAssertEqual(events.stdoutLines, ["/src"])
    }

    func testCdRejectsMissingDir() async throws {
        let session = try await makeSession()
        let events = try await collect(await session.execute("cd nowhere"))
        XCTAssertEqual(events.lastExit, 1)
        XCTAssertFalse(events.stderrLines.isEmpty)
    }

    func testPipeline() async throws {
        let fs = InMemoryVFS(seed: [
            "a.txt": Data("alpha\nbeta".utf8)
        ])
        let session = try await makeSession(fs: fs)
        let events = try await collect(await session.execute("cat a.txt | cat"))
        XCTAssertEqual(events.stdoutLines, ["alpha", "beta"])
        XCTAssertEqual(events.lastExit, 0)
    }

    func testRedirectWritesFile() async throws {
        let fs = InMemoryVFS()
        let session = try await makeSession(fs: fs)
        let events = try await collect(await session.execute("echo persisted > note.txt"))
        XCTAssertEqual(events.lastExit, 0)
        let data = try await fs.read(at: "note.txt")
        XCTAssertEqual(String(data: data, encoding: .utf8), "persisted\n")
    }
}
