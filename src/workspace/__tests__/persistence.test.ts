import {KVWorkspacePersistence, MemoryKVStore} from '../persistence';
import {WorkspaceStore} from '../store';

describe('KVWorkspacePersistence', () => {
  it('persists workspaces and files across instances', async () => {
    const kv = new MemoryKVStore();
    const persistence = new KVWorkspacePersistence(kv);
    const t0 = 1_700_000_000_000;
    let t = t0;
    const store1 = new WorkspaceStore({persistence, now: () => t++});
    await store1.createWorkspace({id: 'a', name: 'Alpha'});
    await store1.writeFile({workspaceID: 'a', path: 'main.go', content: 'package main'});

    // Reload via a new store hitting the same KV.
    const reloaded = await persistence.loadAll();
    expect(reloaded.workspaces).toHaveLength(1);
    expect(reloaded.workspaces[0].name).toBe('Alpha');
    expect(reloaded.files).toHaveLength(1);
    expect(reloaded.files[0].path).toBe('main.go');

    const body = await persistence.loadFile('a', 'main.go');
    expect(body).toBe('package main');
  });

  it('cascades file removal when workspace is deleted', async () => {
    const kv = new MemoryKVStore();
    const persistence = new KVWorkspacePersistence(kv);
    let t = 1;
    const store = new WorkspaceStore({persistence, now: () => t++});
    await store.createWorkspace({id: 'a', name: 'A'});
    await store.writeFile({workspaceID: 'a', path: 'main.go', content: 'x'});
    await store.writeFile({workspaceID: 'a', path: 'pkg/util.go', content: 'y'});
    expect(kv.size()).toBeGreaterThan(0);

    await store.deleteWorkspace('a');
    const after = await persistence.loadAll();
    expect(after.workspaces).toHaveLength(0);
    expect(after.files).toHaveLength(0);
  });

  it('cascades on directory delete', async () => {
    const kv = new MemoryKVStore();
    const persistence = new KVWorkspacePersistence(kv);
    let t = 1;
    const store = new WorkspaceStore({persistence, now: () => t++});
    await store.createWorkspace({id: 'a', name: 'A'});
    await store.createDirectory({workspaceID: 'a', path: 'src'});
    await store.writeFile({workspaceID: 'a', path: 'src/main.go', content: 'x'});
    await store.writeFile({workspaceID: 'a', path: 'src/util.go', content: 'y'});

    await store.deleteFile('a', 'src');

    const after = await persistence.loadAll();
    expect(after.workspaces).toHaveLength(1);
    expect(after.files).toHaveLength(0);
  });

  it('skips malformed entries on load (no crash)', async () => {
    const kv = new MemoryKVStore();
    await kv.set('codex.v1.ws.bad', '{bogus json');
    await kv.set('codex.v1.ws.good', JSON.stringify({
      id: 'good', name: 'OK', createdAt: 1, updatedAt: 1, metadata: {},
    }));
    const persistence = new KVWorkspacePersistence(kv);
    const all = await persistence.loadAll();
    expect(all.workspaces.map(w => w.id)).toEqual(['good']);
  });
});
