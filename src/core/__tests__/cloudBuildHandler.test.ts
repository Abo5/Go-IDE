import {ActionRegistry} from '../actionRegistry';
import {parseManifest} from '../types/manifest';
import {CloudBuildHandler} from '../handlers/cloudBuildHandler';
import {WorkspaceStore} from '../../workspace/store';
import {BuildClient} from '../../cloud/buildClient';
import {HttpClient} from '../../cloud/httpClient';
import cloudBuildManifest from '../manifests/cloud_build_go.json';

interface MockResponse {
  ok: boolean;
  status: number;
  body: object | string;
}

function fakeFetch(responses: MockResponse[]) {
  let i = 0;
  const calls: Array<{url: string; init?: RequestInit}> = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : (input as URL).toString();
    calls.push({url, init});
    const r = responses[i++];
    if (!r) {throw new Error(`out of responses; tried ${url}`);}
    return {
      ok: r.ok,
      status: r.status,
      text: async () =>
        typeof r.body === 'string' ? r.body : JSON.stringify(r.body),
    } as Response;
  }) as unknown as typeof fetch;
  return {fn, calls};
}

describe('CloudBuildHandler', () => {
  it('registers snapshot, then runs build (no missing files)', async () => {
    const {fn, calls} = fakeFetch([
      {
        ok: true,
        status: 200,
        body: {
          snapshotKey: 'snap-abc',
          missingFiles: [],
          createdAt: 1700000000,
        },
      },
      {
        ok: true,
        status: 200,
        body: {exitCode: 0, stdout: 'ok\n', stderr: '', durationMs: 12},
      },
    ]);
    const buildClient = new BuildClient(
      new HttpClient({baseURL: 'http://stub', fetchImpl: fn, retries: 0}),
    );
    const workspaceStore = new WorkspaceStore();
    await workspaceStore.createWorkspace({id: 'ws', name: 'Test'});
    await workspaceStore.writeFile({workspaceID: 'ws', path: 'main.go', content: 'package main'});

    const registry = new ActionRegistry();
    registry.registerManifest(cloudBuildManifest);
    registry.registerHandler(new CloudBuildHandler({buildClient, workspaceStore}));

    const outputs = await registry.run(
      'com.codex.actions.cloud_build_go',
      {workspaceID: 'ws'},
      {command: 'build'},
    );

    expect(String(outputs.stdout)).toContain('ok');
    expect(String(outputs.stdout)).toContain('exit 0');
    expect(calls.length).toBe(2);
    expect(calls[0].url).toBe('http://stub/v1/snapshots');
    expect(calls[1].url).toBe('http://stub/v1/build');
    const buildBody = JSON.parse(String(calls[1].init?.body ?? '{}'));
    expect(buildBody.snapshotKey).toBe('snap-abc');
  });

  it('uploads missing file content before running build', async () => {
    const {fn, calls} = fakeFetch([
      // 1) Register snapshot — server reports the one file as missing.
      {
        ok: true,
        status: 200,
        body: {
          snapshotKey: 'snap-xyz',
          missingFiles: ['__hash_will_be_computed__'],
          createdAt: 1700000000,
        },
      },
      // 2) Upload missing file content.
      {ok: true, status: 201, body: {hash: 'h', sizeBytes: 12}},
      // 3) Build.
      {ok: true, status: 200, body: {exitCode: 0, stdout: '', stderr: '', durationMs: 5}},
    ]);
    const buildClient = new BuildClient(
      new HttpClient({baseURL: 'http://stub', fetchImpl: fn, retries: 0}),
    );
    const workspaceStore = new WorkspaceStore();
    await workspaceStore.createWorkspace({id: 'ws', name: 'T'});
    await workspaceStore.writeFile({workspaceID: 'ws', path: 'main.go', content: 'package main'});

    // Replace responses[0] missingFiles with the actual hash the snapshotter
    // will compute. Easiest: re-mock with the real hash. We compute it by
    // running the snapshotter once.
    const {WorkspaceSnapshotter} = require('../../cloud/snapshotter') as typeof import('../../cloud/snapshotter');
    const snap = new WorkspaceSnapshotter(workspaceStore).build('ws');
    const realHash = snap.files[0].hash;

    const remock = fakeFetch([
      {
        ok: true,
        status: 200,
        body: {snapshotKey: 'snap-xyz', missingFiles: [realHash], createdAt: 1},
      },
      {ok: true, status: 201, body: {hash: realHash, sizeBytes: 12}},
      {ok: true, status: 200, body: {exitCode: 0, stdout: '', stderr: '', durationMs: 5}},
    ]);
    const buildClient2 = new BuildClient(
      new HttpClient({baseURL: 'http://stub', fetchImpl: remock.fn, retries: 0}),
    );
    const registry = new ActionRegistry();
    registry.registerManifest(cloudBuildManifest);
    registry.registerHandler(
      new CloudBuildHandler({buildClient: buildClient2, workspaceStore}),
    );

    await registry.run(
      'com.codex.actions.cloud_build_go',
      {workspaceID: 'ws'},
      {command: 'build'},
    );

    expect(remock.calls.length).toBe(3);
    expect(remock.calls[0].url).toBe('http://stub/v1/snapshots');
    expect(remock.calls[1].url).toBe(
      `http://stub/v1/snapshots/content/${realHash}`,
    );
    expect(remock.calls[1].init?.method).toBe('PUT');
    expect(String(remock.calls[1].init?.body ?? '')).toBe('package main');
    expect(remock.calls[2].url).toBe('http://stub/v1/build');
    // Suppress unused warning.
    void calls;
  });

  it('surfaces stderr in the output text', async () => {
    const {fn} = fakeFetch([
      {ok: true, status: 200, body: {snapshotKey: 's', missingFiles: [], createdAt: 1}},
      {
        ok: true, status: 200,
        body: {exitCode: 1, stdout: '', stderr: 'main.go:2: undefined: foo\n', durationMs: 8},
      },
    ]);
    const buildClient = new BuildClient(
      new HttpClient({baseURL: 'http://stub', fetchImpl: fn, retries: 0}),
    );
    const workspaceStore = new WorkspaceStore();
    await workspaceStore.createWorkspace({id: 'ws', name: 'T'});
    await workspaceStore.writeFile({workspaceID: 'ws', path: 'main.go', content: 'package main'});

    const registry = new ActionRegistry();
    registry.registerManifest(cloudBuildManifest);
    registry.registerHandler(new CloudBuildHandler({buildClient, workspaceStore}));

    const outputs = await registry.run(
      'com.codex.actions.cloud_build_go',
      {workspaceID: 'ws'},
      {command: 'build'},
    );
    expect(String(outputs.stdout)).toContain('STDERR');
    expect(String(outputs.stdout)).toContain('exit 1');
  });

  it('rejects unsupported commands', async () => {
    const {fn} = fakeFetch([]);
    const buildClient = new BuildClient(
      new HttpClient({baseURL: 'http://stub', fetchImpl: fn, retries: 0}),
    );
    const workspaceStore = new WorkspaceStore();
    await workspaceStore.createWorkspace({id: 'ws', name: 'T'});
    await workspaceStore.writeFile({workspaceID: 'ws', path: 'main.go', content: 'x'});

    const registry = new ActionRegistry();
    registry.registerManifest(cloudBuildManifest);
    registry.registerHandler(new CloudBuildHandler({buildClient, workspaceStore}));

    await expect(
      registry.run(
        'com.codex.actions.cloud_build_go',
        {workspaceID: 'ws'},
        {command: 'rm-rf'},
      ),
    ).rejects.toThrow(/unsupported command/);
  });

  it('manifest parses cleanly', () => {
    expect(() => parseManifest(cloudBuildManifest)).not.toThrow();
  });
});
