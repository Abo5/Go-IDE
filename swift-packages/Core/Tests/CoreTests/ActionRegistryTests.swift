import XCTest
@testable import Core

private struct EchoHandler: ActionHandler {
    let handlerID = "test.echo"
    func run(
        manifest: ActionManifest,
        inputs: ActionInputs,
        params: ActionParams,
        context: ActionContext
    ) async throws -> ActionOutputs {
        let value = inputs["value"]?.asText ?? ""
        return ["echoed": .text(value)]
    }
}

private struct UpperHandler: ActionHandler {
    let handlerID = "test.upper"
    func run(
        manifest: ActionManifest,
        inputs: ActionInputs,
        params: ActionParams,
        context: ActionContext
    ) async throws -> ActionOutputs {
        let value = inputs["text"]?.asText ?? ""
        return ["result": .text(value.uppercased())]
    }
}

private struct ConcatHandler: ActionHandler {
    let handlerID = "test.concat"
    func run(
        manifest: ActionManifest,
        inputs: ActionInputs,
        params: ActionParams,
        context: ActionContext
    ) async throws -> ActionOutputs {
        let a = inputs["a"]?.asText ?? ""
        let b = inputs["b"]?.asText ?? ""
        let sep: String
        if case .string(let s) = params["sep"] ?? .string("") { sep = s } else { sep = "" }
        return ["joined": .text(a + sep + b)]
    }
}

private func echoManifest() -> ActionManifest {
    ActionManifest(
        id: "com.test.actions.echo",
        version: "1.0.0",
        displayName: ["en": "Echo"],
        category: .utility,
        inputs: [.init(name: "value", type: .text, multiple: false, required: true)],
        outputs: [.init(name: "echoed", type: .text)],
        capabilities: [],
        handler: "test.echo"
    )
}

final class ActionRegistryTests: XCTestCase {
    func testRegisterAndRun() async throws {
        let registry = ActionRegistry()
        try await registry.register(manifest: echoManifest())
        try await registry.register(handler: EchoHandler())

        let outputs = try await registry.run(
            actionID: "com.test.actions.echo",
            inputs: ["value": .text("hi")],
            params: [:]
        )
        XCTAssertEqual(outputs["echoed"]?.asText, "hi")
    }

    func testActionNotFound() async {
        let registry = ActionRegistry()
        do {
            _ = try await registry.run(
                actionID: "com.does.not.exist",
                inputs: [:],
                params: [:]
            )
            XCTFail("expected throw")
        } catch CodexError.actionNotFound {
            // expected
        } catch {
            XCTFail("unexpected \(error)")
        }
    }

    func testHandlerNotFound() async throws {
        let registry = ActionRegistry()
        try await registry.register(manifest: echoManifest())
        do {
            _ = try await registry.run(
                actionID: "com.test.actions.echo",
                inputs: ["value": .text("x")],
                params: [:]
            )
            XCTFail("expected throw")
        } catch CodexError.handlerNotFound {
            // expected
        } catch {
            XCTFail("unexpected \(error)")
        }
    }

    func testMissingRequiredInput() async throws {
        let registry = ActionRegistry()
        try await registry.register(manifest: echoManifest())
        try await registry.register(handler: EchoHandler())
        do {
            _ = try await registry.run(
                actionID: "com.test.actions.echo",
                inputs: [:],
                params: [:]
            )
            XCTFail("expected throw")
        } catch CodexError.inputValidation(_, let missing) {
            XCTAssertEqual(missing, ["value"])
        } catch {
            XCTFail("unexpected \(error)")
        }
    }

    func testCapabilityDenied() async throws {
        let manifest = ActionManifest(
            id: "com.test.actions.gated",
            version: "1.0.0",
            displayName: ["en": "Gated"],
            category: .utility,
            inputs: [],
            outputs: [.init(name: "ok", type: .text)],
            capabilities: [.readWorkspace],
            handler: "test.echo"
        )
        let registry = ActionRegistry(policy: DenyAllPolicy())
        try await registry.register(manifest: manifest)
        try await registry.register(handler: EchoHandler())
        do {
            _ = try await registry.run(
                actionID: "com.test.actions.gated",
                inputs: [:],
                params: [:]
            )
            XCTFail("expected throw")
        } catch CodexError.capabilityDenied(let cap, _) {
            XCTAssertEqual(cap, .readWorkspace)
        } catch {
            XCTFail("unexpected \(error)")
        }
    }

    func testAuditEntryRecordedOnSuccess() async throws {
        let registry = ActionRegistry()
        try await registry.register(manifest: echoManifest())
        try await registry.register(handler: EchoHandler())

        _ = try await registry.run(
            actionID: "com.test.actions.echo",
            inputs: ["value": .text("x")],
            params: [:]
        )

        let entries = await registry.auditEntries()
        XCTAssertEqual(entries.count, 1)
        XCTAssertEqual(entries.first?.status, .ok)
    }
}

final class WorkflowEngineTests: XCTestCase {
    private func buildRegistry() async throws -> ActionRegistry {
        let r = ActionRegistry()

        let upper = ActionManifest(
            id: "com.test.actions.upper",
            version: "1.0.0",
            displayName: ["en": "Upper"],
            category: .utility,
            inputs: [.init(name: "text", type: .text, multiple: false, required: true)],
            outputs: [.init(name: "result", type: .text)],
            capabilities: [],
            handler: "test.upper"
        )
        let concat = ActionManifest(
            id: "com.test.actions.concat",
            version: "1.0.0",
            displayName: ["en": "Concat"],
            category: .utility,
            inputs: [
                .init(name: "a", type: .text, multiple: false, required: true),
                .init(name: "b", type: .text, multiple: false, required: true)
            ],
            outputs: [.init(name: "joined", type: .text)],
            capabilities: [],
            handler: "test.concat"
        )
        try await r.register(manifest: upper)
        try await r.register(manifest: concat)
        try await r.register(handler: UpperHandler())
        try await r.register(handler: ConcatHandler())
        return r
    }

    func testSingleStepWorkflow() async throws {
        let registry = try await buildRegistry()
        let engine = WorkflowEngine(registry: registry)

        let wf = WorkflowDefinition(
            id: "wf.single",
            version: "1.0.0",
            displayName: "single",
            inputs: ["message": .string("hello")],
            steps: [
                WorkflowStep(
                    actionID: "com.test.actions.upper",
                    bindings: [.init(to: "text", from: "input.message")]
                )
            ]
        )

        let result = try await engine.run(wf)
        XCTAssertEqual(result.finalOutputs["result"]?.asText, "HELLO")
    }

    func testChainedWorkflow() async throws {
        let registry = try await buildRegistry()
        let engine = WorkflowEngine(registry: registry)

        let wf = WorkflowDefinition(
            id: "wf.chain",
            version: "1.0.0",
            displayName: "chain",
            inputs: ["first": .string("foo"), "second": .string("bar")],
            steps: [
                WorkflowStep(
                    actionID: "com.test.actions.upper",
                    bindings: [.init(to: "text", from: "input.first")]
                ),
                WorkflowStep(
                    actionID: "com.test.actions.concat",
                    bindings: [
                        .init(to: "a", from: "step:0.output.result"),
                        .init(to: "b", from: "input.second")
                    ],
                    params: ["sep": .string("-")]
                )
            ]
        )

        let result = try await engine.run(wf)
        XCTAssertEqual(result.finalOutputs["joined"]?.asText, "FOO-bar")
        XCTAssertEqual(result.stepOutputs.count, 2)
    }

    func testRejectsForwardReference() async throws {
        let registry = try await buildRegistry()
        let engine = WorkflowEngine(registry: registry)

        let wf = WorkflowDefinition(
            id: "wf.bad",
            version: "1.0.0",
            displayName: "bad",
            steps: [
                WorkflowStep(
                    actionID: "com.test.actions.upper",
                    bindings: [.init(to: "text", from: "step:1.output.result")]
                ),
                WorkflowStep(
                    actionID: "com.test.actions.upper",
                    bindings: [.init(to: "text", from: "input.x")]
                )
            ]
        )

        do {
            try await engine.validate(wf)
            XCTFail("expected throw")
        } catch CodexError.workflow {
            // expected
        } catch {
            XCTFail("unexpected \(error)")
        }
    }

    func testRejectsUnregisteredAction() async {
        let registry = ActionRegistry()
        let engine = WorkflowEngine(registry: registry)
        let wf = WorkflowDefinition(
            id: "wf.unknown",
            version: "1.0.0",
            displayName: "unknown",
            steps: [WorkflowStep(actionID: "no.such.action")]
        )
        do {
            try await engine.validate(wf)
            XCTFail("expected throw")
        } catch CodexError.workflow {
            // expected
        } catch {
            XCTFail("unexpected \(error)")
        }
    }
}
