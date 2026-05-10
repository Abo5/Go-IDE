import {
  ActionRegistry,
  ActionNotFoundError,
  HandlerNotFoundError,
  InputValidationError,
} from '../actionRegistry';
import {AllowAllPolicy, StaticPolicy, DenyAllPolicy} from '../capabilityPolicy';
import {
  ActionContext,
  ActionHandler,
  ActionInputs,
  ActionManifest,
  ActionOutputs,
  ActionParams,
  CancellationError,
  CapabilityDeniedError,
  InMemoryAuditSink,
} from '../types';

const baseManifest = {
  id: 'com.test.actions.echo',
  version: '1.0.0',
  displayName: {en: 'Echo'},
  category: 'utility',
  inputs: [{name: 'value', type: 'text', multiple: false, required: true}],
  outputs: [{name: 'echoed', type: 'text'}],
  capabilities: [],
  handler: 'test.echo',
};

class EchoHandler implements ActionHandler {
  readonly handlerID = 'test.echo';
  calls = 0;

  async run(
    _manifest: ActionManifest,
    inputs: ActionInputs,
    _params: ActionParams,
    ctx: ActionContext,
  ): Promise<ActionOutputs> {
    this.calls++;
    ctx.checkCancellation();
    return {echoed: String(inputs.value ?? '')};
  }
}

class SlowHandler implements ActionHandler {
  readonly handlerID = 'test.slow';
  async run(
    _m: ActionManifest,
    _i: ActionInputs,
    _p: ActionParams,
    ctx: ActionContext,
  ): Promise<ActionOutputs> {
    await new Promise<void>(resolve => setTimeout(resolve, 5));
    ctx.checkCancellation();
    return {result: 'done'};
  }
}

describe('ActionRegistry', () => {
  it('registers a manifest and runs its handler', async () => {
    const r = new ActionRegistry();
    r.registerManifest(baseManifest);
    const h = new EchoHandler();
    r.registerHandler(h);

    const outputs = await r.run('com.test.actions.echo', {value: 'hello'}, {});
    expect(outputs.echoed).toBe('hello');
    expect(h.calls).toBe(1);
  });

  it('lists registered manifests', () => {
    const r = new ActionRegistry();
    r.registerManifest(baseManifest);
    expect(r.list().map(m => m.id)).toEqual(['com.test.actions.echo']);
  });

  it('rejects duplicate manifest registration', () => {
    const r = new ActionRegistry();
    r.registerManifest(baseManifest);
    expect(() => r.registerManifest(baseManifest)).toThrow();
  });

  it('throws ActionNotFoundError for unknown action', async () => {
    const r = new ActionRegistry();
    await expect(r.run('com.does.not.exist', {}, {})).rejects.toBeInstanceOf(
      ActionNotFoundError,
    );
  });

  it('throws HandlerNotFoundError when manifest references unregistered handler', async () => {
    const r = new ActionRegistry();
    r.registerManifest(baseManifest);
    await expect(
      r.run('com.test.actions.echo', {value: 'x'}, {}),
    ).rejects.toBeInstanceOf(HandlerNotFoundError);
  });

  it('rejects when required input is missing', async () => {
    const r = new ActionRegistry();
    r.registerManifest(baseManifest);
    r.registerHandler(new EchoHandler());

    await expect(r.run('com.test.actions.echo', {}, {})).rejects.toBeInstanceOf(
      InputValidationError,
    );
  });

  it('denies execution when a capability is not granted', async () => {
    const r = new ActionRegistry({policy: new DenyAllPolicy()});
    r.registerManifest({...baseManifest, capabilities: ['read.workspace']});
    r.registerHandler(new EchoHandler());

    await expect(
      r.run('com.test.actions.echo', {value: 'x'}, {}),
    ).rejects.toBeInstanceOf(CapabilityDeniedError);
  });

  it('records audit entry on success', async () => {
    const audit = new InMemoryAuditSink();
    const r = new ActionRegistry({audit});
    r.registerManifest(baseManifest);
    r.registerHandler(new EchoHandler());

    await r.run('com.test.actions.echo', {value: 'x'}, {});

    const entries = audit.list();
    expect(entries).toHaveLength(1);
    expect(entries[0].status).toBe('ok');
    expect(entries[0].actionID).toBe('com.test.actions.echo');
  });

  it('records audit entry on capability denial', async () => {
    const audit = new InMemoryAuditSink();
    const r = new ActionRegistry({
      audit,
      policy: new StaticPolicy([]),
    });
    r.registerManifest({...baseManifest, capabilities: ['read.workspace']});
    r.registerHandler(new EchoHandler());

    await expect(
      r.run('com.test.actions.echo', {value: 'x'}, {}),
    ).rejects.toBeInstanceOf(CapabilityDeniedError);

    const entries = audit.list();
    expect(entries).toHaveLength(1);
    expect(entries[0].status).toBe('denied');
  });

  it('records audit entry on cancellation', async () => {
    const audit = new InMemoryAuditSink();
    const r = new ActionRegistry({audit, policy: new AllowAllPolicy()});
    r.registerManifest({
      ...baseManifest,
      id: 'com.test.actions.slow',
      handler: 'test.slow',
      inputs: [],
    });
    r.registerHandler(new SlowHandler());

    const controller = new AbortController();
    controller.abort();

    await expect(
      r.run('com.test.actions.slow', {}, {}, {cancelSignal: controller.signal}),
    ).rejects.toBeInstanceOf(CancellationError);

    const entries = audit.list();
    expect(entries[0].status).toBe('cancelled');
  });

  it('passes workspaceID through to audit', async () => {
    const audit = new InMemoryAuditSink();
    const r = new ActionRegistry({audit});
    r.registerManifest(baseManifest);
    r.registerHandler(new EchoHandler());

    await r.run('com.test.actions.echo', {value: 'x'}, {}, {
      workspaceID: 'ws-42',
    });

    expect(audit.list()[0].workspaceID).toBe('ws-42');
  });
});
