import {InMemorySharedFileResolver} from '../InMemorySharedFileResolver';

describe('InMemorySharedFileResolver', () => {
  const file = {
    id: 'fp1',
    path: '/tmp/a.pdf',
    mime: 'application/pdf',
    sizeBytes: 1024,
    displayName: 'a.pdf',
    stagedAt: 1,
  };

  it('resolves a staged token', async () => {
    const r = new InMemorySharedFileResolver();
    r.put('t1', [file]);
    const tok = await r.resolve('t1');
    expect(tok?.files[0].displayName).toBe('a.pdf');
  });

  it('returns null for unknown tokens', async () => {
    const r = new InMemorySharedFileResolver();
    expect(await r.resolve('nope')).toBeNull();
  });

  it('clear() removes all tokens', async () => {
    const r = new InMemorySharedFileResolver();
    r.put('t1', [file]);
    r.clear();
    expect(await r.resolve('t1')).toBeNull();
  });
});
