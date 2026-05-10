import {bootstrapRegistry} from '../bootstrap';
import {BUNDLED_MANIFESTS} from '../manifests';
import {STUB_HANDLERS} from '../handlers/stubHandlers';
import {AllowAllPolicy} from '../capabilityPolicy';

describe('bootstrapRegistry', () => {
  it('registers every bundled manifest', () => {
    const registry = bootstrapRegistry();
    expect(registry.list()).toHaveLength(BUNDLED_MANIFESTS.length);
  });

  it('registers stub handlers by default', async () => {
    const registry = bootstrapRegistry({policy: new AllowAllPolicy()});
    // image_to_pdf is in bundled manifests with handler "native.imageToPDF"
    const outputs = await registry.run(
      'com.codex.actions.image_to_pdf',
      {images: [
        {id: 'a', path: '/tmp/a.png', mime: 'image/png', sizeBytes: 1, displayName: 'a.png', stagedAt: 1},
      ]},
      {},
    );
    expect(outputs.pdf).toBeDefined();
  });

  it('skips stub handlers when withoutStubHandlers is true', () => {
    const registry = bootstrapRegistry({withoutStubHandlers: true});
    expect(registry.list()).toHaveLength(BUNDLED_MANIFESTS.length);
    // Running an action with no handler should error.
    return expect(
      registry.run('com.codex.actions.ocr_text', {source: 'x'}, {}),
    ).rejects.toThrow(/Handler/);
  });

  it('STUB_HANDLERS covers every bundled manifest handler id', () => {
    const handlerIds = new Set(STUB_HANDLERS.map(h => h.handlerID));
    for (const raw of BUNDLED_MANIFESTS) {
      const handler = (raw as {handler: string}).handler;
      expect(handlerIds.has(handler)).toBe(true);
    }
  });

  it('extra handlers passed via opts.handlers are registered', () => {
    const custom = {
      handlerID: 'custom.test',
      run: async () => ({}),
    };
    const registry = bootstrapRegistry({
      withoutStubHandlers: true,
      handlers: [custom],
    });
    // No public way to inspect handlers directly, but registering the same
    // handler twice throws — re-registering proves it was registered.
    expect(() => registry.registerHandler(custom)).toThrow();
  });
});
