import XCTest
import Core
@testable import TerminalKit

private struct CountingCommand: TerminalCommand {
    let name: String
    let capabilities: Set<Capability>
    let output: CommandOutput

    func run(
        args: [String],
        stdin: [String],
        context: CommandContext
    ) async throws -> CommandOutput {
        output
    }
}

final class CommandRegistryTests: XCTestCase {
    private func ctx(fs: any VirtualFileSystem) -> CommandContext {
        CommandContext(
            sessionID: "s",
            workspaceID: "ws",
            cwd: "",
            env: [:],
            fs: fs,
            logger: Logger(channel: "test", sink: OSLogSink())
        )
    }

    func testDispatchSingleCommand() async throws {
        let registry = CommandRegistry()
        try await registry.register(EchoCommand())

        let pipeline = Pipeline(commands: [
            CommandInvocation(name: "echo", args: ["hello"])
        ])
        let out = try await registry.dispatch(pipeline: pipeline, context: ctx(fs: InMemoryVFS()))
        XCTAssertEqual(out.stdout, ["hello"])
    }

    func testUnknownCommand() async throws {
        let registry = CommandRegistry()
        let pipeline = Pipeline(commands: [
            CommandInvocation(name: "no-such-thing", args: [])
        ])
        do {
            _ = try await registry.dispatch(pipeline: pipeline, context: ctx(fs: InMemoryVFS()))
            XCTFail("expected throw")
        } catch DispatchError.unknownCommand {
            // expected
        } catch {
            XCTFail("\(error)")
        }
    }

    func testCapabilityDenied() async throws {
        let registry = CommandRegistry(policy: DenyAllPolicy())
        try await registry.register(LsCommand())

        let pipeline = Pipeline(commands: [
            CommandInvocation(name: "ls", args: [])
        ])
        do {
            _ = try await registry.dispatch(pipeline: pipeline, context: ctx(fs: InMemoryVFS()))
            XCTFail("expected throw")
        } catch DispatchError.capabilityDenied(_, let cap) {
            XCTAssertEqual(cap, .readWorkspace)
        } catch {
            XCTFail("\(error)")
        }
    }

    func testPipeFlowsOutputToInput() async throws {
        let registry = CommandRegistry()
        try await registry.register(EchoCommand())
        try await registry.register(CatCommand())

        let pipeline = Pipeline(commands: [
            CommandInvocation(name: "echo", args: ["one"]),
            CommandInvocation(name: "cat", args: [])
        ])
        let out = try await registry.dispatch(pipeline: pipeline, context: ctx(fs: InMemoryVFS()))
        XCTAssertEqual(out.stdout, ["one"])
    }

    func testRedirectWritesToFile() async throws {
        let fs = InMemoryVFS()
        let registry = CommandRegistry()
        try await registry.register(EchoCommand())

        let pipeline = Pipeline(commands: [
            CommandInvocation(
                name: "echo",
                args: ["written"],
                stdoutRedirect: Redirect(target: "out.txt", append: false)
            )
        ])
        let out = try await registry.dispatch(pipeline: pipeline, context: ctx(fs: fs))
        // Redirect consumes the visible stdout.
        XCTAssertEqual(out.stdout, [])
        let data = try await fs.read(at: "out.txt")
        XCTAssertEqual(String(data: data, encoding: .utf8), "written\n")
    }

    func testAuditRecordedOnSuccess() async throws {
        let registry = CommandRegistry()
        try await registry.register(EchoCommand())
        let pipeline = Pipeline(commands: [
            CommandInvocation(name: "echo", args: ["hi"])
        ])
        _ = try await registry.dispatch(pipeline: pipeline, context: ctx(fs: InMemoryVFS()))
        let entries = await registry.auditEntries()
        XCTAssertEqual(entries.count, 1)
        XCTAssertEqual(entries.first?.command, "echo")
        XCTAssertEqual(entries.first?.status, .ok)
    }

    func testAuditRecordedOnDenial() async throws {
        let registry = CommandRegistry(policy: DenyAllPolicy())
        try await registry.register(LsCommand())
        let pipeline = Pipeline(commands: [
            CommandInvocation(name: "ls", args: [])
        ])
        _ = try? await registry.dispatch(pipeline: pipeline, context: ctx(fs: InMemoryVFS()))
        let entries = await registry.auditEntries()
        XCTAssertEqual(entries.count, 1)
        XCTAssertEqual(entries.first?.status, .denied)
    }
}
