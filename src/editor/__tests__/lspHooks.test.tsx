import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {useLSPDocument, LSPConnectionState} from '../lspHooks';
import {CloudLSPClient, WSLike} from '../../cloud/lspClient';
import {LSPDiagnostic} from '../../cloud/lspTypes';

class FakeWS implements WSLike {
  readyState = 0;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: {data: unknown}) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onclose: ((ev: {code: number; reason: string}) => void) | null = null;
  readonly sent: string[] = [];

  send(d: string): void { this.sent.push(d); }
  close(): void { this.readyState = 3; this.onclose?.({code: 1000, reason: 'closed'}); }

  open(): void { this.readyState = 1; this.onopen?.({}); }
  receive(m: object): void { this.onmessage?.({data: JSON.stringify(m)}); }

  parsed(): {method?: string; id?: number; params?: unknown}[] {
    return this.sent.map(s => JSON.parse(s));
  }
  lastWithMethod(method: string): {id?: number; params?: unknown} | null {
    return this.parsed().filter(m => m.method === method).pop() ?? null;
  }
  lastReq(): {method?: string; id?: number; params?: unknown} {
    const reqs = this.parsed().filter(m => typeof m.id === 'number');
    return reqs[reqs.length - 1] ?? {};
  }
}

interface ProbeProps {
  client: CloudLSPClient | null;
  text: string;
  uri: string;
  onState: (s: LSPConnectionState, d: readonly LSPDiagnostic[]) => void;
}

function Probe({client, text, uri, onState}: ProbeProps): React.JSX.Element {
  const r = useLSPDocument(client, {
    uri,
    text,
    workspaceID: 'ws-1',
    rootURI: 'codex://workspace/ws-1',
  });
  React.useEffect(() => {
    onState(r.state, r.diagnostics);
  }, [r.state, r.diagnostics, onState]);
  return null as unknown as React.JSX.Element;
}

describe('useLSPDocument', () => {
  it('reports disabled when no client provided', () => {
    let lastState: LSPConnectionState = 'connecting';
    act(() => {
      TestRenderer.create(
        <Probe
          client={null}
          uri="codex://workspace/ws-1/main.go"
          text="package main"
          onState={s => (lastState = s)}
        />,
      );
    });
    expect(lastState).toBe('disabled');
  });

  it('connects, initializes, and reaches ready state', async () => {
    const ws = new FakeWS();
    const client = new CloudLSPClient({
      url: 'wss://lsp.test',
      wsFactory: () => ws,
      idleTimeoutMs: 1_000_000,
    });

    let lastState: LSPConnectionState = 'connecting';
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    await act(async () => {
      renderer = TestRenderer.create(
        <Probe
          client={client}
          uri="codex://workspace/ws-1/main.go"
          text="package main"
          onState={s => (lastState = s)}
        />,
      );
      // Allow effects to schedule before opening WS.
      await Promise.resolve();
      ws.open();
      // Tick microtasks until initialize request appears (handles
      // schedulers that introduce extra async hops).
      for (let i = 0; i < 5; i++) {
        await Promise.resolve();
        if (ws.parsed().some(m => m.method === 'initialize')) {break;}
      }
      const req = ws.lastReq();
      ws.receive({jsonrpc: '2.0', id: req.id, result: {capabilities: {}}});
      // Let the awaiting promise chain + React effects flush.
      for (let i = 0; i < 5; i++) {await Promise.resolve();}
    });

    expect(lastState).toBe('ready');
    // initialize, initialized, didOpen are all sent.
    expect(ws.parsed().some(m => m.method === 'initialize')).toBe(true);
    expect(ws.parsed().some(m => m.method === 'initialized')).toBe(true);
    expect(ws.parsed().some(m => m.method === 'textDocument/didOpen')).toBe(true);

    (renderer as TestRenderer.ReactTestRenderer | null)?.unmount();
    client.close();
  });

  it('publishDiagnostics for the open document updates state', async () => {
    const ws = new FakeWS();
    const client = new CloudLSPClient({
      url: 'wss://lsp.test',
      wsFactory: () => ws,
      idleTimeoutMs: 1_000_000,
    });
    let lastDiagnostics: readonly LSPDiagnostic[] = [];
    let renderer: TestRenderer.ReactTestRenderer | null = null;

    await act(async () => {
      renderer = TestRenderer.create(
        <Probe
          client={client}
          uri="codex://workspace/ws-1/main.go"
          text="package main"
          onState={(_, d) => (lastDiagnostics = d)}
        />,
      );
      await Promise.resolve();
      ws.open();
      await Promise.resolve();
      const req = ws.lastReq();
      ws.receive({jsonrpc: '2.0', id: req.id, result: {}});
      await Promise.resolve();
      await Promise.resolve();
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
      await Promise.resolve();
    });

    expect(lastDiagnostics.length).toBe(1);
    expect(lastDiagnostics[0].message).toContain('undeclared');

    (renderer as TestRenderer.ReactTestRenderer | null)?.unmount();
    client.close();
  });

  it('ignores diagnostics for other documents', async () => {
    const ws = new FakeWS();
    const client = new CloudLSPClient({
      url: 'wss://lsp.test',
      wsFactory: () => ws,
      idleTimeoutMs: 1_000_000,
    });
    let lastDiagnostics: readonly LSPDiagnostic[] = [];
    let renderer: TestRenderer.ReactTestRenderer | null = null;

    await act(async () => {
      renderer = TestRenderer.create(
        <Probe
          client={client}
          uri="codex://workspace/ws-1/main.go"
          text="package main"
          onState={(_, d) => (lastDiagnostics = d)}
        />,
      );
      await Promise.resolve();
      ws.open();
      await Promise.resolve();
      const req = ws.lastReq();
      ws.receive({jsonrpc: '2.0', id: req.id, result: {}});
      await Promise.resolve();
      await Promise.resolve();
      ws.receive({
        jsonrpc: '2.0',
        method: 'textDocument/publishDiagnostics',
        params: {
          uri: 'codex://workspace/ws-1/other.go',
          diagnostics: [{range: {start: {line: 0, character: 0}, end: {line: 0, character: 1}}, severity: 1, message: 'irrelevant'}],
        },
      });
      await Promise.resolve();
    });
    expect(lastDiagnostics).toEqual([]);
    (renderer as TestRenderer.ReactTestRenderer | null)?.unmount();
    client.close();
  });
});
