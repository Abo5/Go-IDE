import {WorkflowRegistry} from '../workflowRegistry';
import {bootstrap, bootstrapRegistry} from '../bootstrap';
import {BUNDLED_WORKFLOWS} from '../workflows';
import {WorkflowDefinition, WorkflowDefinitionSchema} from '../types';

describe('WorkflowRegistry', () => {
  it('parses and registers a valid workflow', () => {
    const wf = WorkflowDefinitionSchema.parse({
      id: 'wf.test',
      version: '1.0.0',
      displayName: 'Test',
      schemaVersion: 1,
      inputs: {},
      params: {},
      steps: [
        {
          actionID: 'com.test.action',
          bindings: [{to: 'x', from: 'input.value'}],
          params: {},
        },
      ],
    });
    const r = new WorkflowRegistry();
    r.register(wf);
    expect(r.has('wf.test')).toBe(true);
    expect(r.get('wf.test').displayName).toBe('Test');
  });

  it('rejects duplicate registration', () => {
    const r = new WorkflowRegistry();
    const wf: WorkflowDefinition = {
      id: 'wf.dup',
      version: '1.0.0',
      displayName: 'Dup',
      schemaVersion: 1,
      inputs: {},
      params: {},
      steps: [{actionID: 'a', bindings: [], params: {}}],
    };
    r.register(wf);
    expect(() => r.register(wf)).toThrow();
  });

  it('rejects malformed workflow shape', () => {
    const r = new WorkflowRegistry();
    expect(() => r.register({not: 'a workflow'})).toThrow();
  });

  it('list() returns alphabetical order', () => {
    const r = new WorkflowRegistry();
    r.register({
      id: 'wf.b', version: '1.0.0', displayName: 'Banana', schemaVersion: 1,
      inputs: {}, params: {}, steps: [{actionID: 'a', bindings: [], params: {}}],
    });
    r.register({
      id: 'wf.a', version: '1.0.0', displayName: 'Apple', schemaVersion: 1,
      inputs: {}, params: {}, steps: [{actionID: 'a', bindings: [], params: {}}],
    });
    expect(r.list().map(w => w.displayName)).toEqual(['Apple', 'Banana']);
  });
});

describe('Bundled workflows', () => {
  it('every bundled workflow parses cleanly', () => {
    for (const raw of BUNDLED_WORKFLOWS) {
      expect(() => WorkflowDefinitionSchema.parse(raw)).not.toThrow();
    }
  });

  it('every bundled workflow references registered actions', () => {
    const registry = bootstrapRegistry();
    const knownActions = new Set(registry.list().map(m => m.id));
    for (const raw of BUNDLED_WORKFLOWS) {
      const wf = WorkflowDefinitionSchema.parse(raw);
      for (const step of wf.steps) {
        expect(knownActions.has(step.actionID)).toBe(true);
      }
    }
  });

  it('bootstrap() seeds both registries', () => {
    const {registry, workflows} = bootstrap();
    expect(registry.list().length).toBeGreaterThan(0);
    expect(workflows.list().length).toBe(BUNDLED_WORKFLOWS.length);
  });

  it('bootstrap() with withoutBundledWorkflows skips workflows', () => {
    const {workflows} = bootstrap({withoutBundledWorkflows: true});
    expect(workflows.list().length).toBe(0);
  });
});
