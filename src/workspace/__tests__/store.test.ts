import {WorkspaceStore} from '../store';
import {WorkspaceError} from '../types';

function makeStore(now = 1_700_000_000_000): WorkspaceStore {
  let t = now;
  return new WorkspaceStore({now: () => t++});
}

describe('WorkspaceStore — workspaces', () => {
  it('creates and lists workspaces', async () => {
    const store = makeStore();
    await store.createWorkspace({id: 'a', name: 'Alpha'});
    await store.createWorkspace({id: 'b', name: 'Beta'});
    const list = store.listWorkspaces();
    expect(list.map(w => w.id)).toEqual(['b', 'a']); // most recent first
  });

  it('rejects duplicate ids', async () => {
    const store = makeStore();
    await store.createWorkspace({id: 'a', name: 'Alpha'});
    await expect(
      store.createWorkspace({id: 'a', name: 'Alt'}),
    ).rejects.toBeInstanceOf(WorkspaceError);
  });

  it('rejects malformed ids', async () => {
    const store = makeStore();
    await expect(
      store.createWorkspace({id: 'has space', name: 'x'}),
    ).rejects.toThrow();
  });

  it('renames a workspace and bumps updatedAt', async () => {
    const store = makeStore();
    const ws = await store.createWorkspace({id: 'a', name: 'Alpha'});
    const renamed = await store.renameWorkspace('a', 'Apex');
    expect(renamed.name).toBe('Apex');
    expect(renamed.updatedAt).toBeGreaterThanOrEqual(ws.updatedAt);
  });

  it('deletes a workspace and cascades files', async () => {
    const store = makeStore();
    await store.createWorkspace({id: 'a', name: 'Alpha'});
    await store.writeFile({workspaceID: 'a', path: 'main.go', content: 'package main'});
    await store.deleteWorkspace('a');
    expect(store.hasWorkspace('a')).toBe(false);
    expect(() => store.listFiles('a')).toThrow(WorkspaceError);
  });

  it('throws on get/delete of unknown workspace', async () => {
    const store = makeStore();
    expect(() => store.getWorkspace('nope')).toThrow(WorkspaceError);
    await expect(store.deleteWorkspace('nope')).rejects.toBeInstanceOf(
      WorkspaceError,
    );
  });
});

describe('WorkspaceStore — files', () => {
  it('writes and reads a file with utf-8 size', async () => {
    const store = makeStore();
    await store.createWorkspace({id: 'a', name: 'A'});
    const file = await store.writeFile({
      workspaceID: 'a',
      path: 'مرحبا.go',
      content: 'package main // مرحبا',
    });
    expect(file.sizeBytes).toBeGreaterThan('package main // '.length);
    expect(store.readFile('a', 'مرحبا.go')).toContain('مرحبا');
  });

  it('lists direct children only', async () => {
    const store = makeStore();
    await store.createWorkspace({id: 'a', name: 'A'});
    await store.writeFile({workspaceID: 'a', path: 'main.go', content: ''});
    await store.writeFile({workspaceID: 'a', path: 'pkg/util.go', content: ''});
    await store.createDirectory({workspaceID: 'a', path: 'pkg'});
    const root = store.listFiles('a');
    expect(root.map(f => f.path).sort()).toEqual(['main.go', 'pkg']);
  });

  it('lists files under a subdirectory', async () => {
    const store = makeStore();
    await store.createWorkspace({id: 'a', name: 'A'});
    await store.writeFile({workspaceID: 'a', path: 'pkg/util.go', content: ''});
    await store.writeFile({workspaceID: 'a', path: 'pkg/test.go', content: ''});
    const sub = store.listFiles('a', 'pkg');
    expect(sub.map(f => f.path).sort()).toEqual(['pkg/test.go', 'pkg/util.go']);
  });

  it('rejects absolute paths', async () => {
    const store = makeStore();
    await store.createWorkspace({id: 'a', name: 'A'});
    await expect(
      store.writeFile({workspaceID: 'a', path: '/main.go', content: ''}),
    ).rejects.toThrow();
  });

  it('rejects ".." in paths', async () => {
    const store = makeStore();
    await store.createWorkspace({id: 'a', name: 'A'});
    await expect(
      store.writeFile({workspaceID: 'a', path: '../escape.txt', content: ''}),
    ).rejects.toThrow();
  });

  it('deletes a directory recursively', async () => {
    const store = makeStore();
    await store.createWorkspace({id: 'a', name: 'A'});
    await store.createDirectory({workspaceID: 'a', path: 'src'});
    await store.writeFile({workspaceID: 'a', path: 'src/main.go', content: ''});
    await store.writeFile({workspaceID: 'a', path: 'src/util/x.go', content: ''});
    await store.deleteFile('a', 'src');
    expect(store.listFiles('a').map(f => f.path)).toEqual([]);
  });

  it('rejects writing into a non-existent workspace', async () => {
    const store = makeStore();
    await expect(
      store.writeFile({workspaceID: 'nope', path: 'x.go', content: ''}),
    ).rejects.toBeInstanceOf(WorkspaceError);
  });

  it('readFile throws when path is a directory', async () => {
    const store = makeStore();
    await store.createWorkspace({id: 'a', name: 'A'});
    await store.createDirectory({workspaceID: 'a', path: 'pkg'});
    expect(() => store.readFile('a', 'pkg')).toThrow(WorkspaceError);
  });
});
