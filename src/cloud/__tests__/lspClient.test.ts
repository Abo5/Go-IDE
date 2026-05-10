import {CloudLSPClient, WSLike} from '../lspClient';
import {LSPPublishDiagnosticsParams} from '../lspTypes';

class FakeWS implements WSLike {
  readyState = 0;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: {data: unknown}) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onclose: ((ev: {code: number; reason: string}) => void) | null = null;

  readonly sent: string[] = [];

  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.readyState = 3;
    this.onclose?.({code: 1000, reason: 'closed'});
  }

  /** Test helper: simulate connection open. */
  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }

  /** Test helper: deliver a JSON server message. */
  receive(message: object): void {
    this.onmessage?.({data: JSON.stringify(message)});
  }

  /** Returns the most recent JSON message, parsed. */
  lastSent(): {jsonrpc?: string; id?: number; method?: string; params?: unknown; result?: unknown} {
    return JSON.parse(this.sent[this.sent.length - 1] ?? '{}');
  }

  /** Returns all messages of a given method. */
  messagesOf(method: string): {method?: string; params?: unknown; id?: number}[] {
    return this.sent
      .map(s => JSON.parse(s))
      .filter(m => m.method === method);
  }
}

function makeClient(): {client: CloudLSPClient; ws: FakeWS} {
  const ws = new FakeWS();
  const client = new CloudLSPClient({
    url: 'wss://lsp.test',
    wsFactory: () => ws,
    idleTimeoutMs: 1_000_000,
  });
  return {client, ws};
}

describe('CloudLSPClient', () => {
  it('sends initialize then initialized when connecting', async () => {
    const {client, ws} = makeClient();
    const connect = client.connect();
    ws.open();
    await connect;

    const initPromise = client.initialize({
      workspaceID: 'ws-1',
      rootURI: 'codex://workspace/ws-1',
      files: [
        {
          uri: 'codex://workspace/ws-1/main.go',
          languageId: 'go',
          version: 1,
          text: 'package main',
        },
      ],
    });

    // Server replies to initialize.
    const initRequest = ws.lastSent();
    expect(initRequest.method).toBe('initialize');
    ws.receive({jsonrpc: '2.0', id: initRequest.id, result: {capabilities: {}}});

    await initPromise;

    expect(ws.messagesOf('initialized').length).toBe(1);
    expect(ws.messagesOf('textDocument/didOpen').length).toBe(1);
  });

  it('completion resolves to a list', async () => {
    const {client, ws} = makeClient();
    const connect = client.connect();
    ws.open();
    await connect;

    const promise = client.completion(
      'codex://workspace/ws-1/main.go',
      {line: 0, character: 0},
    );
    const req = ws.lastSent();
    expect(req.method).toBe('textDocument/completion');
    ws.receive({
      jsonrpc: '2.0',
      id: req.id,
      result: {isIncomplete: false, items: [{label: 'fmt'}]},
    });
    const list = await promise;
    expect(list.items[0].label).toBe('fmt');
  });

  it('completion accepts a bare array result', async () => {
    const {client, ws} = makeClient();
    const connect = client.connect();
    ws.open();
    await connect;

    const promise = client.completion(
      'codex://workspace/ws-1/main.go',
      {line: 0, character: 0},
    );
    const req = ws.lastSent();
    ws.receive({jsonrpc: '2.0', id: req.id, result: [{label: 'Println'}]});
    const list = await promise;
    expect(list.items[0].label).toBe('Println');
  });

  it('hover returns null when server replies null', async () => {
    const {client, ws} = makeClient();
    const connect = client.connect();
    ws.open();
    await connect;
    const promise = client.hover('codex://x.go', {line: 0, character: 0});
    const req = ws.lastSent();
    ws.receive({jsonrpc: '2.0', id: req.id, result: null});
    expect(await promise).toBeNull();
  });

  it('hover returns markdown contents from server', async () => {
    const {client, ws} = makeClient();
    const connect = client.connect();
    ws.open();
    await connect;
    const promise = client.hover('codex://x.go', {line: 0, character: 0});
    const req = ws.lastSent();
    ws.receive({
      jsonrpc: '2.0',
      id: req.id,
      result: {contents: {kind: 'markdown', value: '**fmt**\n\nA package.'}},
    });
    const r = await promise;
    expect(r?.contents.kind).toBe('markdown');
    expect(r?.contents.value).toContain('fmt');
  });

  it('hover normalizes string contents to plaintext', async () => {
    const {client, ws} = makeClient();
    const connect = client.connect();
    ws.open();
    await connect;
    const promise = client.hover('codex://x.go', {line: 0, character: 0});
    const req = ws.lastSent();
    ws.receive({jsonrpc: '2.0', id: req.id, result: {contents: 'plain hover text'}});
    const r = await promise;
    expect(r?.contents.kind).toBe('plaintext');
    expect(r?.contents.value).toBe('plain hover text');
  });

  it('definition normalizes single-location to array', async () => {
    const {client, ws} = makeClient();
    const connect = client.connect();
    ws.open();
    await connect;

    const promise = client.definition(
      'codex://workspace/ws-1/main.go',
      {line: 0, character: 0},
    );
    const req = ws.lastSent();
    ws.receive({
      jsonrpc: '2.0',
      id: req.id,
      result: {uri: 'x', range: {start: {line: 0, character: 0}, end: {line: 0, character: 1}}},
    });
    const locs = await promise;
    expect(locs).toHaveLength(1);
  });

  it('publishDiagnostics fires registered listeners', async () => {
    const {client, ws} = makeClient();
    const connect = client.connect();
    ws.open();
    await connect;

    let captured: LSPPublishDiagnosticsParams | null = null;
    client.onDiagnostics(p => {
      captured = p;
    });

    ws.receive({
      jsonrpc: '2.0',
      method: 'textDocument/publishDiagnostics',
      params: {
        uri: 'codex://workspace/ws-1/main.go',
        diagnostics: [
          {
            range: {start: {line: 0, character: 0}, end: {line: 0, character: 5}},
            severity: 1,
            message: 'undeclared name: foo',
          },
        ],
      },
    });
    const cap = captured as LSPPublishDiagnosticsParams | null;
    expect(cap?.diagnostics[0].message).toContain('undeclared');
  });

  it('rejects pending requests when connection closes', async () => {
    const {client, ws} = makeClient();
    const connect = client.connect();
    ws.open();
    await connect;

    const promise = client.completion('x', {line: 0, character: 0});
    ws.close();
    await expect(promise).rejects.toThrow(/closed/);
  });

  it('returns an error when server replies with error', async () => {
    const {client, ws} = makeClient();
    const connect = client.connect();
    ws.open();
    await connect;

    const promise = client.completion('x', {line: 0, character: 0});
    const req = ws.lastSent();
    ws.receive({
      jsonrpc: '2.0',
      id: req.id,
      error: {code: -32603, message: 'workspace not initialized'},
    });
    await expect(promise).rejects.toThrow(/workspace not initialized/);
  });

  it('appends ?token=… when authToken is provided', () => {
    const ws = new FakeWS();
    const client = new CloudLSPClient({
      url: 'wss://lsp.test/v1?session=abc',
      authToken: () => 'mytoken',
      wsFactory: url => {
        // factory captures the URL — assert here.
        expect(url).toContain('token=mytoken');
        return ws;
      },
    });
    void client.connect();
    expect.assertions(1);
  });
});
