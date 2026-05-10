import XCTest
@testable import TerminalKit

final class VFSPathNormalizationTests: XCTestCase {
    func testCollapsesEmptySegments() throws {
        XCTAssertEqual(try normalizeVirtualPath("///foo//bar"), "foo/bar")
        XCTAssertEqual(try normalizeVirtualPath("foo/./bar"), "foo/bar")
    }

    func testRejectsParentRefs() {
        XCTAssertThrowsError(try normalizeVirtualPath("../etc")) { error in
            guard case VFSError.escapesRoot = error else { return XCTFail("\(error)") }
        }
        XCTAssertThrowsError(try normalizeVirtualPath("foo/../../bar")) { error in
            guard case VFSError.escapesRoot = error else { return XCTFail("\(error)") }
        }
    }

    func testEmptyAndRoot() throws {
        XCTAssertEqual(try normalizeVirtualPath(""), "")
        XCTAssertEqual(try normalizeVirtualPath("/"), "")
    }
}

final class InMemoryVFSTests: XCTestCase {
    func testWriteAndRead() async throws {
        let fs = InMemoryVFS()
        try await fs.write(Data("hello".utf8), to: "a.txt", append: false)
        let data = try await fs.read(at: "a.txt")
        XCTAssertEqual(String(data: data, encoding: .utf8), "hello")
    }

    func testAppend() async throws {
        let fs = InMemoryVFS()
        try await fs.write(Data("a".utf8), to: "x.log", append: false)
        try await fs.write(Data("b".utf8), to: "x.log", append: true)
        let data = try await fs.read(at: "x.log")
        XCTAssertEqual(String(data: data, encoding: .utf8), "ab")
    }

    func testListDirectChildren() async throws {
        let fs = InMemoryVFS()
        try await fs.write(Data(), to: "a.txt", append: false)
        try await fs.write(Data(), to: "sub/b.txt", append: false)
        let entries = try await fs.list(at: "")
        XCTAssertEqual(entries.map(\.name).sorted(), ["a.txt", "sub"])
        let isDir = entries.first(where: { $0.name == "sub" })?.isDirectory
        XCTAssertEqual(isDir, true)
    }

    func testListSubdirectory() async throws {
        let fs = InMemoryVFS()
        try await fs.write(Data("x".utf8), to: "sub/b.txt", append: false)
        let entries = try await fs.list(at: "sub")
        XCTAssertEqual(entries.map(\.name), ["b.txt"])
    }

    func testReadMissing() async {
        let fs = InMemoryVFS()
        do {
            _ = try await fs.read(at: "nope.txt")
            XCTFail("expected throw")
        } catch let err as VFSError {
            guard case .notFound = err else { return XCTFail("\(err)") }
        } catch {
            XCTFail("\(error)")
        }
    }

    func testRemove() async throws {
        let fs = InMemoryVFS()
        try await fs.write(Data(), to: "a.txt", append: false)
        try await fs.remove(at: "a.txt")
        let exists = await fs.exists(at: "a.txt")
        XCTAssertFalse(exists)
    }

    func testCreateAndCheckIsDirectory() async throws {
        let fs = InMemoryVFS()
        try await fs.createDirectory(at: "src")
        let isDir = await fs.isDirectory(at: "src")
        XCTAssertTrue(isDir)
    }

    func testSeed() async throws {
        let fs = InMemoryVFS(seed: ["hello.txt": Data("hi".utf8)])
        let data = try await fs.read(at: "hello.txt")
        XCTAssertEqual(String(data: data, encoding: .utf8), "hi")
    }

    func testEscapingPathRejected() async {
        let fs = InMemoryVFS()
        do {
            _ = try await fs.read(at: "../etc/passwd")
            XCTFail("expected throw")
        } catch let err as VFSError {
            guard case .escapesRoot = err else { return XCTFail("\(err)") }
        } catch {
            XCTFail("\(error)")
        }
    }
}
