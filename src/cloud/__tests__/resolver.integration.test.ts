/**
 * Cloud integration test: spawns the real `module-resolver` Go binary and
 * exercises the TS client against it.
 *
 * Excluded from `npm test` by jest config; run via `npm run test:integration`.
 * Requires:
 *   - Go toolchain on PATH
 *   - Internet not required (StubResolver is fully local)
 */
import {spawn, ChildProcess} from 'child_process';
import {createServer} from 'net';
import * as path from 'path';
import {HttpClient} from '../httpClient';
import {ModuleResolverClient} from '../moduleResolverClient';

const REPO_ROOT = path.resolve(__dirname, '../../..');
const RESOLVER_DIR = path.join(REPO_ROOT, 'cloud-services/module-resolver');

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

async function waitFor(url: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastErr: unknown = null;
  while (Date.now() < deadline) {
    try {
      const resp = await fetch(url);
      if (resp.ok) {return;}
    } catch (err) {
      lastErr = err;
    }
    await new Promise<void>(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`waitFor(${url}) timed out: ${String(lastErr)}`);
}

describe('module-resolver — integration', () => {
  let proc: ChildProcess;
  let baseURL: string;

  beforeAll(async () => {
    const port = await freePort();
    baseURL = `http://127.0.0.1:${port}`;
    proc = spawn('go', ['run', '.'], {
      cwd: RESOLVER_DIR,
      env: {...process.env, PORT: String(port)},
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    proc.stderr?.on('data', d => {
      // surface useful logs in test output
      process.stderr.write(`[resolver] ${d}`);
    });
    await waitFor(`${baseURL}/healthz`, 30_000);
  }, 40_000);

  afterAll(() => {
    if (proc && !proc.killed) {
      proc.kill('SIGTERM');
    }
  });

  it('resolves a module via the real server', async () => {
    const http = new HttpClient({baseURL, retries: 0});
    const client = new ModuleResolverClient(http);
    const resp = await client.resolve({
      workspaceId: 'ws-int',
      module: 'github.com/foo/bar',
      version: 'v1.2.3',
    });
    expect(resp.module).toBe('github.com/foo/bar');
    expect(resp.version).toBe('v1.2.3');
    expect(resp.goMod).toContain('module github.com/foo/bar');
  });

  it('rejects malformed module path', async () => {
    const http = new HttpClient({baseURL, retries: 0});
    const client = new ModuleResolverClient(http);
    await expect(
      client.resolve({
        workspaceId: 'ws-int',
        module: 'not_a_module',
        version: 'v1.0.0',
      }),
    ).rejects.toMatchObject({status: 400});
  });

  it('reports healthy', async () => {
    const http = new HttpClient({baseURL, retries: 0});
    const client = new ModuleResolverClient(http);
    expect(await client.health()).toBe(true);
  });
});
