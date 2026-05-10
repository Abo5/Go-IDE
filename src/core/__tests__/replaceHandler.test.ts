import {ActionRegistry} from '../actionRegistry';
import {ActionContext, ActionHandler, ActionInputs, ActionManifest, ActionOutputs, ActionParams} from '../types';

class StaticHandler implements ActionHandler {
  constructor(public readonly handlerID: string, private readonly value: string) {}
  async run(_m: ActionManifest, _i: ActionInputs, _p: ActionParams, _c: ActionContext): Promise<ActionOutputs> {
    return {echoed: this.value};
  }
}

const manifest = {
  id: 'com.t.swap',
  version: '1.0.0',
  displayName: {en: 'Swap'},
  category: 'utility',
  inputs: [],
  outputs: [{name: 'echoed', type: 'text'}],
  capabilities: [],
  handler: 'h.swap',
};

describe('ActionRegistry.replaceHandler', () => {
  it('registers a handler when none exists', async () => {
    const r = new ActionRegistry();
    r.registerManifest(manifest);
    r.replaceHandler(new StaticHandler('h.swap', 'one'));
    const out = await r.run('com.t.swap', {}, {});
    expect(out.echoed).toBe('one');
  });

  it('overwrites an existing handler with the same id', async () => {
    const r = new ActionRegistry();
    r.registerManifest(manifest);
    r.registerHandler(new StaticHandler('h.swap', 'one'));
    r.replaceHandler(new StaticHandler('h.swap', 'two'));
    const out = await r.run('com.t.swap', {}, {});
    expect(out.echoed).toBe('two');
  });
});
