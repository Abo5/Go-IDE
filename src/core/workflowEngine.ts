import {ActionRegistry} from './actionRegistry';
import {
  ActionInputs,
  ActionOutputs,
  ActionParams,
  WorkflowDefinition,
  WorkflowStep,
  WorkflowValidationError,
} from './types';

export interface WorkflowRunOptions {
  workspaceID?: string | null;
  cancelSignal?: AbortSignal;
  /**
   * Runtime overrides for workflow inputs. Used when the inputs are
   * file pointers / objects that don't fit the JSON-storable schema in
   * `WorkflowDefinition.inputs`. Keys override workflow-static inputs.
   */
  inputs?: Record<string, unknown>;
}

export interface WorkflowRunResult {
  /** Outputs of every step, indexed by position. */
  readonly stepOutputs: ReadonlyArray<ActionOutputs>;
  /** Outputs of the final step (the "result" of the workflow). */
  readonly finalOutputs: ActionOutputs;
}

const BINDING_RE = /^(input|param|step):?([^\s]*)$/;

export class WorkflowEngine {
  private readonly registry: ActionRegistry;

  constructor(registry: ActionRegistry) {
    this.registry = registry;
  }

  /**
   * Validates that every step's actionID exists in the registry. Does not run
   * anything. Useful as a pre-flight check before showing the user a Run button.
   */
  validate(workflow: WorkflowDefinition): void {
    for (let i = 0; i < workflow.steps.length; i++) {
      const step = workflow.steps[i];
      if (!this.registry.hasAction(step.actionID)) {
        throw new WorkflowValidationError(
          `Step ${i}: action "${step.actionID}" is not registered`,
        );
      }
      // Forward references are not allowed in v1.
      for (const binding of step.bindings) {
        if (binding.from.startsWith('step:')) {
          const m = binding.from.match(/^step:(\d+)\.output\./);
          if (!m) {
            throw new WorkflowValidationError(
              `Step ${i}: malformed binding "${binding.from}"`,
            );
          }
          const refIdx = Number(m[1]);
          if (refIdx >= i) {
            throw new WorkflowValidationError(
              `Step ${i} cannot reference step ${refIdx} (forward reference)`,
            );
          }
        }
      }
    }
  }

  async run(
    workflow: WorkflowDefinition,
    opts: WorkflowRunOptions = {},
  ): Promise<WorkflowRunResult> {
    this.validate(workflow);

    const stepOutputs: ActionOutputs[] = [];
    for (let i = 0; i < workflow.steps.length; i++) {
      if (opts.cancelSignal?.aborted) {
        const err = new Error('Workflow cancelled');
        err.name = 'CancellationError';
        throw err;
      }

      const step = workflow.steps[i];
      const inputs = this.resolveInputs(workflow, step, stepOutputs, opts.inputs);
      const params = this.resolveParams(workflow, step);

      const outputs = await this.registry.run(step.actionID, inputs, params, {
        workspaceID: opts.workspaceID,
        cancelSignal: opts.cancelSignal,
      });
      stepOutputs.push(outputs);
    }

    return {
      stepOutputs,
      finalOutputs: stepOutputs[stepOutputs.length - 1] ?? {},
    };
  }

  private resolveInputs(
    workflow: WorkflowDefinition,
    step: WorkflowStep,
    completedOutputs: readonly ActionOutputs[],
    runtimeInputs: Record<string, unknown> | undefined,
  ): ActionInputs {
    const inputs: ActionInputs = {};
    for (const binding of step.bindings) {
      const value = this.resolveBinding(
        binding.from,
        workflow,
        completedOutputs,
        runtimeInputs,
      );
      // Cast: we trust manifest authors here; runtime contract is documented.
      inputs[binding.to] = value as ActionInputs[string];
    }
    return inputs;
  }

  private resolveParams(
    workflow: WorkflowDefinition,
    step: WorkflowStep,
  ): ActionParams {
    return {...workflow.params, ...step.params};
  }

  private resolveBinding(
    expr: string,
    workflow: WorkflowDefinition,
    completedOutputs: readonly ActionOutputs[],
    runtimeInputs: Record<string, unknown> | undefined,
  ): unknown {
    if (expr.startsWith('input.')) {
      const key = expr.slice('input.'.length);
      if (runtimeInputs && key in runtimeInputs) {
        return runtimeInputs[key];
      }
      if (!(key in workflow.inputs)) {
        throw new WorkflowValidationError(
          `Workflow input "${key}" not provided`,
        );
      }
      return workflow.inputs[key];
    }

    if (expr.startsWith('param.')) {
      const key = expr.slice('param.'.length);
      if (!(key in workflow.params)) {
        throw new WorkflowValidationError(
          `Workflow param "${key}" not provided`,
        );
      }
      return workflow.params[key];
    }

    const stepMatch = expr.match(/^step:(\d+)\.output\.(.+)$/);
    if (stepMatch) {
      const idx = Number(stepMatch[1]);
      const key = stepMatch[2];
      const outputs = completedOutputs[idx];
      if (!outputs) {
        throw new WorkflowValidationError(
          `Cannot resolve "${expr}": step ${idx} has not run`,
        );
      }
      if (!(key in outputs)) {
        throw new WorkflowValidationError(
          `Step ${idx} did not produce output "${key}"`,
        );
      }
      return outputs[key];
    }

    if (!BINDING_RE.test(expr)) {
      throw new WorkflowValidationError(`Malformed binding: "${expr}"`);
    }
    throw new WorkflowValidationError(`Unsupported binding: "${expr}"`);
  }
}
