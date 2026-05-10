import {WorkspaceStore} from '../store';
import {seedDemoWorkspace} from '../seedDemo';

describe('seedDemoWorkspace', () => {
  it('creates the demo workspace on first run', async () => {
    const store = new WorkspaceStore();
    const r = await seedDemoWorkspace(store);
    expect(r.created).toBe(true);
    expect(r.workspaceID).toBe('ws_demo');
    expect(store.listFiles('ws_demo').map(f => f.path).sort()).toEqual([
      'README.md',
      'main.go',
    ]);
    expect(store.readFile('ws_demo', 'main.go')).toContain('package main');
  });

  it('is idempotent (does not duplicate)', async () => {
    const store = new WorkspaceStore();
    await seedDemoWorkspace(store);
    const r = await seedDemoWorkspace(store);
    expect(r.created).toBe(false);
    expect(store.listFiles('ws_demo')).toHaveLength(2);
  });

  it('does not seed when the user already has workspaces', async () => {
    const store = new WorkspaceStore();
    await store.createWorkspace({id: 'mine', name: 'Existing'});
    const r = await seedDemoWorkspace(store);
    expect(r.created).toBe(false);
    expect(r.workspaceID).toBe('');
    expect(store.hasWorkspace('ws_demo')).toBe(false);
  });
});
