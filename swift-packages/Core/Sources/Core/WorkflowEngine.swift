import Foundation

public struct WorkflowRunResult: Sendable {
    public let stepOutputs: [ActionOutputs]
    public let finalOutputs: ActionOutputs
}

/// Linear workflow engine. v1 only supports straight-line steps; bindings
/// reference earlier steps with `step:N.output.Y`. Forward references are
/// rejected at validate() time.
public actor WorkflowEngine {
    private let registry: ActionRegistry

    public init(registry: ActionRegistry) {
        self.registry = registry
    }

    public func validate(_ workflow: WorkflowDefinition) async throws {
        for (i, step) in workflow.steps.enumerated() {
            let exists = await registry.has(actionID: step.actionID)
            if !exists {
                throw CodexError.workflow(
                    "Step \(i): action \"\(step.actionID)\" is not registered"
                )
            }
            for binding in step.bindings {
                if binding.from.hasPrefix("step:") {
                    guard let idx = parseStepIndex(binding.from) else {
                        throw CodexError.workflow(
                            "Step \(i): malformed binding \"\(binding.from)\""
                        )
                    }
                    if idx >= i {
                        throw CodexError.workflow(
                            "Step \(i) cannot reference step \(idx) (forward reference)"
                        )
                    }
                }
            }
        }
    }

    public func run(
        _ workflow: WorkflowDefinition,
        inputs runtimeInputs: [String: ActionInputValue] = [:],
        workspaceID: String? = nil
    ) async throws -> WorkflowRunResult {
        try await validate(workflow)

        var stepOutputs: [ActionOutputs] = []
        for (i, step) in workflow.steps.enumerated() {
            try Task.checkCancellation()

            let inputs = try resolveInputs(
                step: step,
                workflow: workflow,
                completed: stepOutputs,
                runtimeInputs: runtimeInputs
            )
            let params = mergedParams(workflow: workflow, step: step)

            let outputs = try await registry.run(
                actionID: step.actionID,
                inputs: inputs,
                params: params,
                workspaceID: workspaceID
            )
            stepOutputs.append(outputs)
            _ = i
        }

        return WorkflowRunResult(
            stepOutputs: stepOutputs,
            finalOutputs: stepOutputs.last ?? [:]
        )
    }

    // MARK: - Helpers

    private func resolveInputs(
        step: WorkflowStep,
        workflow: WorkflowDefinition,
        completed: [ActionOutputs],
        runtimeInputs: [String: ActionInputValue]
    ) throws -> ActionInputs {
        var inputs: ActionInputs = [:]
        for binding in step.bindings {
            inputs[binding.to] = try resolveBinding(
                binding.from,
                workflow: workflow,
                completed: completed,
                runtimeInputs: runtimeInputs
            )
        }
        return inputs
    }

    private func resolveBinding(
        _ expr: String,
        workflow: WorkflowDefinition,
        completed: [ActionOutputs],
        runtimeInputs: [String: ActionInputValue]
    ) throws -> ActionInputValue {
        if expr.hasPrefix("input.") {
            let key = String(expr.dropFirst("input.".count))
            if let runtime = runtimeInputs[key] {
                return runtime
            }
            if let scalar = workflow.inputs[key] {
                return scalarToInputValue(scalar)
            }
            throw CodexError.workflow("Workflow input \"\(key)\" not provided")
        }

        if expr.hasPrefix("param.") {
            let key = String(expr.dropFirst("param.".count))
            guard let scalar = workflow.params[key] else {
                throw CodexError.workflow("Workflow param \"\(key)\" not provided")
            }
            return scalarToInputValue(scalar)
        }

        if expr.hasPrefix("step:") {
            guard let idx = parseStepIndex(expr),
                  let key = parseStepOutputKey(expr) else {
                throw CodexError.workflow("Malformed step binding \"\(expr)\"")
            }
            guard idx < completed.count else {
                throw CodexError.workflow(
                    "Cannot resolve \"\(expr)\": step \(idx) has not run"
                )
            }
            guard let outputValue = completed[idx][key] else {
                throw CodexError.workflow(
                    "Step \(idx) did not produce output \"\(key)\""
                )
            }
            return outputToInputValue(outputValue)
        }

        throw CodexError.workflow("Unsupported binding: \"\(expr)\"")
    }

    private func mergedParams(
        workflow: WorkflowDefinition,
        step: WorkflowStep
    ) -> ActionParams {
        var p = workflow.params
        for (k, v) in step.params { p[k] = v }
        return p
    }

    private func parseStepIndex(_ expr: String) -> Int? {
        // Format: "step:<digits>.output.<key>"
        guard expr.hasPrefix("step:") else { return nil }
        let afterPrefix = expr.dropFirst("step:".count)
        guard let dot = afterPrefix.firstIndex(of: ".") else { return nil }
        return Int(afterPrefix[..<dot])
    }

    private func parseStepOutputKey(_ expr: String) -> String? {
        guard let range = expr.range(of: ".output.") else { return nil }
        return String(expr[range.upperBound...])
    }

    private func scalarToInputValue(_ p: ParamValue) -> ActionInputValue {
        switch p {
        case .string(let s):  return .text(s)
        case .number(let n):  return .text(String(n))
        case .boolean(let b): return .text(b ? "true" : "false")
        }
    }

    private func outputToInputValue(_ o: ActionOutputValue) -> ActionInputValue {
        switch o {
        case .file(let f):  return .file(f)
        case .files(let f): return .files(f)
        case .text(let t):  return .text(t)
        case .url(let u):   return .url(u)
        }
    }
}
