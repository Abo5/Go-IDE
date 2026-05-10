/**
 * Integration test: spawns the real Go `build-service` and exercises the
 * snapshot → build flow from the TS clients. Excluded from `npm test`;
 * run with `npm run test:integration`.
 */
import {spawn, ChildProcess} from 'child_process';
import {createServer} from 'net';
import * as path from 'path';
import {HttpClient} from '../httpClient';
import {BuildClient} from '../buildClient';
import {WorkspaceStore} from '../../workspace/store';
import {WorkspaceSnapshotter} from '../snapshotter';

const REPO_ROOT = path.resolve(__dirname, '../../..');
const BUILD_DIR = path.join(REPO_ROOT, 'cloud-services/build-service');

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, () => {
      const addr = srv.address();
      if (addr && typeof addr === 'object') {
        const port = addr.port;
        srv.close(() => resolve(port));
      } else {
        reject(new Error('failed to obtain port'));
      }
    });
  });
}

async function waitForHealth(url: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastErr: unknown = null;
  while (Date.now() < deadline) {
    try {
      const resp = await fetch(url);
      if (resp.ok) {return;}
    } catch (err) {
      lastErr = err;
    }
    await new Promise<void>(r => setTimeout(r, 100));
  }
  throw new Error(`waitForHealth(${url}) timed out: ${String(lastErr)}`);
}

describe('build-service — integration', () => {
  let proc: ChildProcess;
  let port: number;

  beforeAll(async () => {
    port = await freePort();
    proc = spawn('go', ['run', '.'], {
      cwd: BUILD_DIR,
      env: {...process.env, PORT: String(port)},
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    proc.stderr?.on('data', d => process.stderr.write(`[build] ${d}`));
    await waitForHealth(`http://127.0.0.1:${port}/healthz`, 30_000);
  }, 40_000);

  afterAll(() => {
    if (proc && !proc.killed) {proc.kill('SIGTERM');}
  });

  it('register snapshot → run build round-trips successfully', async () => {
    const baseURL = `http://127.0.0.1:${port}`;
    const http = new HttpClient({baseURL, retries: 0});
    const client = new BuildClient(http);

    const manifest = await client.registerSnapshot({
      workspaceId: 'ws-int',
      files: [
        {path: 'main.go', sizeBytes: 12, hash: 'aaaa'},
        {path: 'go.mod', sizeBytes: 4, hash: 'bbbb'},
      ],
    });
    expect(manifest.snapshotKey.startsWith('snap-')).toBe(true);
    expect(manifest.missingFiles).toEqual(['aaaa', 'bbbb']);

    const buildResp = await client.run({
      workspaceId: 'ws-int',
      snapshotKey: manifest.snapshotKey,
      command: 'build',
    });
    expect(buildResp.exitCode).toBe(0);
    expect(buildResp.stdout).toContain('build');
  }, 30_000);

  it('rejects empty snapshot manifest with 400', async () => {
    const baseURL = `http://127.0.0.1:${port}`;
    const http = new HttpClient({baseURL, retries: 0});
    const client = new BuildClient(http);

    await expect(
      client.registerSnapshot({workspaceId: 'ws-int', files: []}),
    ).rejects.toThrow();
  });

  it('full snapshot binary upload loop: register → upload → re-register → build', async () => {
    // This is the end-to-end shape of what the app actually does. Earlier
    // tests poked individual endpoints; this one stitches the whole flow
    // together against the real server, using the real snapshotter to
    // produce hashes (so a server-side hash-format drift would break it).
    const baseURL = `http://127.0.0.1:${port}`;
    const http = new HttpClient({baseURL, retries: 0});
    const client = new BuildClient(http);

    // Build a tiny in-memory workspace with two files.
    const wsStore = new WorkspaceStore();
    await wsStore.createWorkspace({id: 'ws-snap-int', name: 'snap'});
    await wsStore.writeFile({
      workspaceID: 'ws-snap-int',
      path: 'main.go',
      content: 'package main\nfunc main() { println("hi") }\n',
    });
    await wsStore.writeFile({
      workspaceID: 'ws-snap-int',
      path: 'go.mod',
      content: 'module snap\n\ngo 1.21\n',
    });

    const snapshotter = new WorkspaceSnapshotter(wsStore);
    const manifest = snapshotter.build('ws-snap-int');
    expect(manifest.files).toHaveLength(2);

    // 1) Register the manifest. Server hasn't seen any of these hashes yet.
    const reg1 = await client.registerSnapshot(manifest);
    expect(reg1.missingFiles).toHaveLength(2);
    const sortedHashes = [...manifest.files.map(f => f.hash)].sort();
    expect([...reg1.missingFiles].sort()).toEqual(sortedHashes);

    // 2) Upload bytes for every missing hash.
    for (const hash of reg1.missingFiles) {
      const content = snapshotter.contentFor(hash);
      expect(content).not.toBeNull();
      await client.uploadSnapshotFile(hash, content as string);
    }

    // 3) Re-register: server now reports zero missing files.
    const reg2 = await client.registerSnapshot(manifest);
    expect(reg2.snapshotKey).toBe(reg1.snapshotKey);
    expect(reg2.missingFiles).toEqual([]);

    // 4) Run build against the now-complete snapshot.
    const buildResp = await client.run({
      workspaceId: 'ws-snap-int',
      snapshotKey: reg2.snapshotKey,
      command: 'build',
    });
    expect(buildResp.exitCode).toBe(0);
  }, 30_000);

  it('rejects oversize content uploads with 413', async () => {
    // Sanity-check the server's MaxBytes guard. The skeleton caps at 8 MiB;
    // anything larger should bounce without OOM-ing the dev box.
    const baseURL = `http://127.0.0.1:${port}`;
    const http = new HttpClient({baseURL, retries: 0});
    const client = new BuildClient(http);
    const huge = 'A'.repeat(9 * 1024 * 1024); // 9 MiB
    await expect(
      client.uploadSnapshotFile('deadbeef', huge),
    ).rejects.toMatchObject({status: 413});
  }, 30_000);

  it('rejects unknown build commands at the server', async () => {
    const baseURL = `http://127.0.0.1:${port}`;
    const http = new HttpClient({baseURL, retries: 0});
    const client = new BuildClient(http);

    await expect(
      client.run({
        workspaceId: 'ws-int',
        snapshotKey: 'snap-anything',
        command: 'rm-rf' as 'build',
      }),
    ).rejects.toMatchObject({status: 400});
  });
});
