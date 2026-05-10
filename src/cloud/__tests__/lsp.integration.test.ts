/**
 * Integration test: spawns the real Go `lsp-service` and drives it from
 * the TS `CloudLSPClient` over a real WebSocket. Excluded from the
 * default `npm test`; run with `npm run test:integration`.
 */
import {spawn, ChildProcess} from 'child_process';
import {createServer} from 'net';
import * as path from 'path';
import {CloudLSPClient} from '../lspClient';
import {LSPPublishDiagnosticsParams} from '../lspTypes';

const REPO_ROOT = path.resolve(__dirname, '../../..');
const LSP_DIR = path.join(REPO_ROOT, 'cloud-services/lsp-service');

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

async function waitForHealth(url: string, timeoutMs = 15_000): Promise<void> {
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

describe('lsp-service — integration', () => {
  let proc: ChildProcess;
  let port: number;

  beforeAll(async () => {
    port = await freePort();
    proc = spawn('go', ['run', '.'], {
      cwd: LSP_DIR,
      env: {...process.env, PORT: String(port)},
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    proc.stderr?.on('data', d => process.stderr.write(`[lsp] ${d}`));
    await waitForHealth(`http://127.0.0.1:${port}/healthz`, 30_000);
  }, 40_000);

  afterAll(() => {
    if (proc && !proc.killed) {proc.kill('SIGTERM');}
  });

  it('initialize round-trip and canned completion', async () => {
    const client = new CloudLSPClient({
      url: `ws://127.0.0.1:${port}/v1/lsp`,
      idleTimeoutMs: 60_000,
    });
    await client.connect();
    await client.initialize({
      workspaceID: 'ws-int',
      rootURI: 'codex://workspace/ws-int',
      files: [
        {
          uri: 'codex://workspace/ws-int/main.go',
          languageId: 'go',
          version: 1,
          text: 'package main',
        },
      ],
    });

    const list = await client.completion(
      'codex://workspace/ws-int/main.go',
      {line: 0, character: 0},
    );
    expect(list.items.some(i => i.label === 'fmt.Println')).toBe(true);
    client.close();
  }, 30_000);

  it('publishDiagnostics fires for documents containing TODO', async () => {
    const client = new CloudLSPClient({
      url: `ws://127.0.0.1:${port}/v1/lsp`,
      idleTimeoutMs: 60_000,
    });
    const seen: LSPPublishDiagnosticsParams[] = [];
    client.onDiagnostics(p => seen.push(p));
    await client.connect();

    await client.initialize({
      workspaceID: 'ws-int',
      rootURI: 'codex://workspace/ws-int',
      files: [
        {
          uri: 'codex://workspace/ws-int/with-todo.go',
          languageId: 'go',
          version: 1,
          text: 'package main\n// TODO: review me\nfunc main() {}',
        },
      ],
    });

    // Server pushes diagnostics asynchronously after didOpen.
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline && seen.length === 0) {
      await new Promise<void>(r => setTimeout(r, 50));
    }
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0].diagnostics[0].message).toContain('TODO marker');
    client.close();
  }, 30_000);
});
