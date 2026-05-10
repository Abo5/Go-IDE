import {
  LSPCompletionItem,
  LSPCompletionList,
  LSPLocation,
  LSPPosition,
  LSPPublishDiagnosticsParams,
  LSPTextDocumentContentChangeEvent,
  LSPTextDocumentItem,
} from './lspTypes';

/**
 * Subset of the WebSocket interface we rely on. Tests pass a fake.
 */
export interface WSLike {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: {data: unknown}) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: {code: number; reason: string}) => void) | null;
  readyState: number;
}

export type WSFactory = (url: string) => WSLike;

export interface CloudLSPClientOptions {
  url: string;
  /** Auth token returned by `authToken()` is sent as `?token=` because
   *  WebSocket browsers don't accept custom headers. */
  authToken?: () => string | null;
  /** WebSocket factory. Tests inject a mock. */
  wsFactory?: WSFactory;
  /** Idle timeout (no message in this many ms) → close. */
  idleTimeoutMs?: number;
}

export interface InitializeOptions {
  workspaceID: string;
  /** Root workspace path the server should treat as the project root. */
  rootURI: string;
  /** Initial files in the workspace (for workspaceFolders / didOpen). */
  files?: readonly LSPTextDocumentItem[];
}

export type DiagnosticsListener = (
  params: LSPPublishDiagnosticsParams,
) => void;

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  method: string;
}

/**
 * Cloud LSP client over JSON-RPC 2.0 WebSocket. Implements just enough of
 * LSP for the editor MVP: initialize, textDocument/didOpen, didChange,
 * completion, definition, diagnostics push.
 *
 * Streaming diagnostics: server pushes `textDocument/publishDiagnostics`
 * notifications; clients subscribe via `onDiagnostics`.
 */
export class CloudLSPClient {
  private readonly url: string;
  private readonly authToken?: () => string | null;
  private readonly wsFactory: WSFactory;
  private readonly idleTimeoutMs: number;

  private ws: WSLike | null = null;
  private nextID = 1;
  private readonly pending = new Map<number, PendingRequest>();
  private readonly diagListeners = new Set<DiagnosticsListener>();
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private connectPromise: Promise<void> | null = null;

  constructor(opts: CloudLSPClientOptions) {
    this.url = opts.url;
    this.authToken = opts.authToken;
    const defaultFactory: WSFactory = u =>

      new (globalThis as any).WebSocket(u) as WSLike;
    this.wsFactory = opts.wsFactory ?? defaultFactory;
    this.idleTimeoutMs = opts.idleTimeoutMs ?? 60_000;
  }

  // ---------- Connection ----------

  async connect(): Promise<void> {
    if (this.connectPromise) {return this.connectPromise;}
    this.connectPromise = new Promise<void>((resolve, reject) => {
      const token = this.authToken?.() ?? null;
      const url = token
        ? this.url + (this.url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token)
        : this.url;
      const ws = this.wsFactory(url);
      this.ws = ws;
      ws.onopen = () => {
        this.bumpIdle();
        resolve();
      };
      ws.onmessage = ev => this.onMessage(String((ev as {data: unknown}).data));
      ws.onerror = e => {
        const err = new Error('WebSocket error');

        (err as any).cause = e;
        if (!ws.readyState || ws.readyState !== 1) {reject(err);}
        for (const p of this.pending.values()) {p.reject(err);}
        this.pending.clear();
      };
      ws.onclose = () => {
        this.clearIdleTimer();
        for (const p of this.pending.values()) {
          p.reject(new Error('connection closed'));
        }
        this.pending.clear();
        this.connectPromise = null;
        this.ws = null;
      };
    });
    return this.connectPromise;
  }

  close(): void {
    this.clearIdleTimer();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connectPromise = null;
  }

  // ---------- Public LSP surface ----------

  async initialize(opts: InitializeOptions): Promise<void> {
    await this.request('initialize', {
      processId: null,
      clientInfo: {name: 'codex', version: '0.1.0'},
      rootUri: opts.rootURI,
      capabilities: {
        textDocument: {
          synchronization: {dynamicRegistration: false},
          completion: {dynamicRegistration: false},
          publishDiagnostics: {relatedInformation: true},
        },
        workspace: {workspaceFolders: true},
      },
      workspaceFolders: [{uri: opts.rootURI, name: opts.workspaceID}],
    });
    this.notify('initialized', {});
    for (const file of opts.files ?? []) {
      this.didOpen(file);
    }
  }

  didOpen(doc: LSPTextDocumentItem): void {
    this.notify('textDocument/didOpen', {textDocument: doc});
  }

  didChange(
    uri: string,
    version: number,
    changes: readonly LSPTextDocumentContentChangeEvent[],
  ): void {
    this.notify('textDocument/didChange', {
      textDocument: {uri, version},
      contentChanges: changes,
    });
  }

  didClose(uri: string): void {
    this.notify('textDocument/didClose', {textDocument: {uri}});
  }

  async completion(
    uri: string,
    position: LSPPosition,
  ): Promise<LSPCompletionList> {
    const r = await this.request('textDocument/completion', {
      textDocument: {uri},
      position,
    });
    if (r === null || r === undefined) {return {isIncomplete: false, items: []};}
    if (Array.isArray(r)) {
      return {
        isIncomplete: false,
        items: r as readonly LSPCompletionItem[],
      };
    }
    return r as LSPCompletionList;
  }

  async hover(
    uri: string,
    position: LSPPosition,
  ): Promise<{contents: {kind: 'markdown' | 'plaintext'; value: string}} | null> {
    const r = (await this.request('textDocument/hover', {
      textDocument: {uri},
      position,
    })) as
      | {contents: {kind: 'markdown' | 'plaintext'; value: string}}
      | {contents: string}
      | null;
    if (!r) {return null;}
    if (typeof r.contents === 'string') {
      return {contents: {kind: 'plaintext', value: r.contents}};
    }
    return r as {contents: {kind: 'markdown' | 'plaintext'; value: string}};
  }

  async definition(
    uri: string,
    position: LSPPosition,
  ): Promise<readonly LSPLocation[]> {
    const r = (await this.request('textDocument/definition', {
      textDocument: {uri},
      position,
    })) as LSPLocation | LSPLocation[] | null;
    if (!r) {return [];}
    return Array.isArray(r) ? r : [r];
  }

  onDiagnostics(listener: DiagnosticsListener): () => void {
    this.diagListeners.add(listener);
    return () => this.diagListeners.delete(listener);
  }

  // ---------- Internals ----------

  private request(method: string, params: unknown): Promise<unknown> {
    if (!this.ws) {
      return Promise.reject(new Error('not connected'));
    }
    const id = this.nextID++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, {resolve, reject, method});
      this.send({jsonrpc: '2.0', id, method, params});
    });
  }

  private notify(method: string, params: unknown): void {
    if (!this.ws) {return;}
    this.send({jsonrpc: '2.0', method, params});
  }

  private send(message: unknown): void {
    this.ws?.send(JSON.stringify(message));
    this.bumpIdle();
  }

  private onMessage(raw: string): void {
    this.bumpIdle();
    let msg: {
      id?: number;
      method?: string;
      params?: unknown;
      result?: unknown;
      error?: {message?: string; code?: number};
    };
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (typeof msg.id === 'number') {
      const pending = this.pending.get(msg.id);
      if (!pending) {return;}
      this.pending.delete(msg.id);
      if (msg.error) {
        pending.reject(
          new Error(`LSP ${pending.method} failed: ${msg.error.message ?? 'unknown'}`),
        );
      } else {
        pending.resolve(msg.result);
      }
      return;
    }
    if (msg.method === 'textDocument/publishDiagnostics') {
      const p = msg.params as LSPPublishDiagnosticsParams | undefined;
      if (p) {
        for (const l of this.diagListeners) {
          try {
            l(p);
          } catch {
            // listeners are isolated; one bad subscriber doesn't kill others.
          }
        }
      }
    }
    // Other server-side notifications (window/logMessage, etc.) are
    // currently ignored; add handlers here when needed.
  }

  private bumpIdle(): void {
    this.clearIdleTimer();
    const handle = setTimeout(() => this.close(), this.idleTimeoutMs);
    // On Node, .unref() lets the process / Jest worker exit cleanly even
    // when an idle timer is still scheduled. RN's setTimeout returns a
    // number, so guard with a typeof check.
    const maybeUnref = (handle as unknown as {unref?: () => void}).unref;
    if (typeof maybeUnref === 'function') {
      maybeUnref.call(handle);
    }
    this.idleTimer = handle;
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }
}
