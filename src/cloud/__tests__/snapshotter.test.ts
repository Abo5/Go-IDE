import {WorkspaceSnapshotter, fnv1a64} from '../snapshotter';
import {WorkspaceStore} from '../../workspace/store';

describe('fnv1a64', () => {
  it('returns 16 hex chars', () => {
    expect(fnv1a64('').length).toBe(16);
    expect(fnv1a64('hello world').length).toBe(16);
  });

  it('is deterministic', () => {
    expect(fnv1a64('hello')).toBe(fnv1a64('hello'));
  });

  it('is sensitive to single-char changes', () => {
    expect(fnv1a64('hello')).not.toBe(fnv1a64('hellp'));
  });
});

describe('WorkspaceSnapshotter', () => {
  it('produces a manifest of all non-directory files', async () => {
    const store = new WorkspaceStore();
    await store.createWorkspace({id: 'ws', name: 'T'});
    await store.writeFile({workspaceID: 'ws', path: 'main.go', content: 'package main'});
    await store.writeFile({workspaceID: 'ws', path: 'pkg/util.go', content: 'package pkg'});
    await store.createDirectory({workspaceID: 'ws', path: 'docs'});

    const snapshotter = new WorkspaceSnapshotter(store);
    const manifest = snapshotter.build('ws');
    expect(manifest.workspaceId).toBe('ws');
    expect(manifest.files.map(f => f.path).sort()).toEqual(['main.go', 'pkg/util.go']);
    for (const f of manifest.files as ReadonlyArray<{path: string; sizeBytes: number; hash: string}>) {
      expect(f.hash.length).toBe(16);
      expect(f.sizeBytes).toBeGreaterThan(0);
    }
  });

  it('produces stable hashes between runs', async () => {
    const store = new WorkspaceStore();
    await store.createWorkspace({id: 'ws', name: 'T'});
    await store.writeFile({workspaceID: 'ws', path: 'a.go', content: 'package main'});

    const a = new WorkspaceSnapshotter(store).build('ws');
    const b = new WorkspaceSnapshotter(store).build('ws');
    expect(a.files[0].hash).toBe(b.files[0].hash);
  });

  it('changes hash when content changes', async () => {
    const store = new WorkspaceStore();
    await store.createWorkspace({id: 'ws', name: 'T'});
    await store.writeFile({workspaceID: 'ws', path: 'a.go', content: 'one'});
    const before = new WorkspaceSnapshotter(store).build('ws').files[0].hash;
    await store.writeFile({workspaceID: 'ws', path: 'a.go', content: 'two'});
    const after = new WorkspaceSnapshotter(store).build('ws').files[0].hash;
    expect(before).not.toBe(after);
  });

  it('contentFor returns the file body for a known hash', async () => {
    const store = new WorkspaceStore();
    await store.createWorkspace({id: 'ws', name: 'T'});
    await store.writeFile({workspaceID: 'ws', path: 'a.go', content: 'package main'});
    const snapshotter = new WorkspaceSnapshotter(store);
    const manifest = snapshotter.build('ws');
    const hash = manifest.files[0].hash;
    expect(snapshotter.contentFor(hash)).toBe('package main');
  });

  it('contentFor returns null for unknown hash', async () => {
    const store = new WorkspaceStore();
    await store.createWorkspace({id: 'ws', name: 'T'});
    await store.writeFile({workspaceID: 'ws', path: 'a.go', content: 'x'});
    const snapshotter = new WorkspaceSnapshotter(store);
    snapshotter.build('ws');
    expect(snapshotter.contentFor('not-a-real-hash')).toBeNull();
  });

  it('contentFor resets between build() calls', async () => {
    const store = new WorkspaceStore();
    await store.createWorkspace({id: 'ws', name: 'T'});
    await store.writeFile({workspaceID: 'ws', path: 'a.go', content: 'first'});
    const snapshotter = new WorkspaceSnapshotter(store);
    const firstHash = snapshotter.build('ws').files[0].hash;

    // Replace file; old hash should no longer be retrievable.
    await store.writeFile({workspaceID: 'ws', path: 'a.go', content: 'second'});
    snapshotter.build('ws');
    expect(snapshotter.contentFor(firstHash)).toBeNull();
  });
});
