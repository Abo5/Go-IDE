import {ActionRegistry} from '../actionRegistry';
import {WorkflowEngine} from '../workflowEngine';
import {
  ActionContext,
  ActionHandler,
  ActionInputs,
  ActionManifest,
  ActionOutputs,
  ActionParams,
  WorkflowDefinitionSchema,
  WorkflowValidationError,
} from '../types';

class UpperHandler implements ActionHandler {
  readonly handlerID = 'test.upper';
  async run(
    _m: ActionManifest,
    inputs: ActionInputs,
  ): Promise<ActionOutputs> {
    return {result: String(inputs.text ?? '').toUpperCase()};
  }
}

class ConcatHandler implements ActionHandler {
  readonly handlerID = 'test.concat';
  async run(
    _m: ActionManifest,
    inputs: ActionInputs,
    params: ActionParams,
  ): Promise<ActionOutputs> {
    const sep = String(params.sep ?? '');
    const a = String(inputs.a ?? '');
    const b = String(inputs.b ?? '');
    return {joined: `${a}${sep}${b}`};
  }
}

function buildRegistry(): ActionRegistry {
  const r = new ActionRegistry();
  r.registerManifest({
    id: 'com.test.actions.upper',
    version: '1.0.0',
    displayName: {en: 'Upper'},
    category: 'utility',
    inputs: [{name: 'text', type: 'text', multiple: false, required: true}],
    outputs: [{name: 'result', type: 'text'}],
    capabilities: [],
    handler: 'test.upper',
  });
  r.registerManifest({
    id: 'com.test.actions.concat',
    version: '1.0.0',
    displayName: {en: 'Concat'},
    category: 'utility',
    inputs: [
      {name: 'a', type: 'text', multiple: false, required: true},
      {name: 'b', type: 'text', multiple: false, required: true},
    ],
    outputs: [{name: 'joined', type: 'text'}],
    capabilities: [],
    handler: 'test.concat',
  });
  r.registerHandler(new UpperHandler());
  r.registerHandler(new ConcatHandler());
  return r;
}

describe('WorkflowEngine', () => {
  it('runs a single-step workflow', async () => {
    const r = buildRegistry();
    const engine = new WorkflowEngine(r);

    const wf = WorkflowDefinitionSchema.parse({
      id: 'wf.single',
      version: '1.0.0',
      displayName: 'single',
      schemaVersion: 1,
      inputs: {message: 'hello'},
      params: {},
      steps: [
        {
          actionID: 'com.test.actions.upper',
          bindings: [{to: 'text', from: 'input.message'}],
          params: {},
        },
      ],
    });

    const result = await engine.run(wf);
    expect(result.finalOutputs.result).toBe('HELLO');
  });

  it('chains step outputs to next inputs', async () => {
    const r = buildRegistry();
    const engine = new WorkflowEngine(r);

    const wf = WorkflowDefinitionSchema.parse({
      id: 'wf.chain',
      version: '1.0.0',
      displayName: 'chain',
      schemaVersion: 1,
      inputs: {first: 'foo', second: 'bar'},
      params: {},
      steps: [
        {
          actionID: 'com.test.actions.upper',
          bindings: [{to: 'text', from: 'input.first'}],
          params: {},
        },
        {
          actionID: 'com.test.actions.concat',
          bindings: [
            {to: 'a', from: 'step:0.output.result'},
            {to: 'b', from: 'input.second'},
          ],
          params: {sep: '-'},
        },
      ],
    });

    const result = await engine.run(wf);
    expect(result.finalOutputs.joined).toBe('FOO-bar');
    expect(result.stepOutputs).toHaveLength(2);
  });

  it('rejects forward references at validate()', () => {
    const r = buildRegistry();
    const engine = new WorkflowEngine(r);

    const wf = WorkflowDefinitionSchema.parse({
      id: 'wf.bad',
      version: '1.0.0',
      displayName: 'bad',
      schemaVersion: 1,
      inputs: {},
      params: {},
      steps: [
        {
          actionID: 'com.test.actions.upper',
          bindings: [{to: 'text', from: 'step:1.output.result'}],
          params: {},
        },
        {
          actionID: 'com.test.actions.upper',
          bindings: [{to: 'text', from: 'input.x'}],
          params: {},
        },
      ],
    });

    expect(() => engine.validate(wf)).toThrow(WorkflowValidationError);
  });

  it('rejects unregistered actionID at validate()', () => {
    const r = buildRegistry();
    const engine = new WorkflowEngine(r);

    const wf = WorkflowDefinitionSchema.parse({
      id: 'wf.bad',
      version: '1.0.0',
      displayName: 'bad',
      schemaVersion: 1,
      inputs: {},
      params: {},
      steps: [
        {
          actionID: 'com.unknown.action',
          bindings: [],
          params: {},
        },
      ],
    });

    expect(() => engine.validate(wf)).toThrow(WorkflowValidationError);
  });

  it('errors when a binding references missing workflow input', async () => {
    const r = buildRegistry();
    const engine = new WorkflowEngine(r);

    const wf = WorkflowDefinitionSchema.parse({
      id: 'wf.miss',
      version: '1.0.0',
      displayName: 'miss',
      schemaVersion: 1,
      inputs: {},
      params: {},
      steps: [
        {
          actionID: 'com.test.actions.upper',
          bindings: [{to: 'text', from: 'input.absent'}],
          params: {},
        },
      ],
    });

    await expect(engine.run(wf)).rejects.toBeInstanceOf(
      WorkflowValidationError,
    );
  });

  it('cancels mid-workflow when AbortSignal fires before step', async () => {
    const r = buildRegistry();
    const engine = new WorkflowEngine(r);

    const wf = WorkflowDefinitionSchema.parse({
      id: 'wf.cancel',
      version: '1.0.0',
      displayName: 'cancel',
      schemaVersion: 1,
      inputs: {x: 'a'},
      params: {},
      steps: [
        {
          actionID: 'com.test.actions.upper',
          bindings: [{to: 'text', from: 'input.x'}],
          params: {},
        },
      ],
    });

    const ctrl = new AbortController();
    ctrl.abort();
    await expect(engine.run(wf, {cancelSignal: ctrl.signal})).rejects.toThrow(
      /cancel/i,
    );
  });
});
