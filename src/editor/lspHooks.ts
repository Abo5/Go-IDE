import {useEffect, useRef, useState} from 'react';
import {CloudLSPClient} from '../cloud/lspClient';
import {LSPDiagnostic} from '../cloud/lspTypes';

export type LSPConnectionState =
  | 'disabled'   // no LSP client provided
  | 'connecting'
  | 'ready'
  | 'error'
  | 'closed';

export interface UseLSPDocumentOptions {
  /** Logical URI for this file. Same value identifies the file in subsequent edits. */
  uri: string;
  /** Initial document text. */
  text: string;
  /** Workspace identifier for the initialize call. */
  workspaceID: string;
  /** Root URI to send to the server (e.g., `codex://workspace/<id>`). */
  rootURI?: string;
  /** Language id (e.g., "go"). */
  languageId?: string;
}

export interface UseLSPDocumentResult {
  state: LSPConnectionState;
  diagnostics: readonly LSPDiagnostic[];
  errorMessage: string | null;
}

/**
 * Drives an LSP session for a single document. Hooks responsibilities:
 *   - Connect + initialize on mount.
 *   - Send `didOpen` then `didChange` when text changes.
 *   - Buffer the latest diagnostics for the document.
 *
 * If `client` is null (no LSP configured), the hook returns `disabled`
 * immediately and no work happens — the editor falls back to local
 * diagnostics from the regex parser.
 */
export function useLSPDocument(
  client: CloudLSPClient | null,
  opts: UseLSPDocumentOptions,
): UseLSPDocumentResult {
  const [state, setState] = useState<LSPConnectionState>(
    client ? 'connecting' : 'disabled',
  );
  const [diagnostics, setDiagnostics] = useState<readonly LSPDiagnostic[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const versionRef = useRef(1);
  const lastTextRef = useRef<string>(opts.text);
  const initializedRef = useRef(false);

  // Connect + initialize.
  useEffect(() => {
    if (!client) {
      setState('disabled');
      return;
    }
    let cancelled = false;
    setState('connecting');
    setErrorMessage(null);
    const rootURI = opts.rootURI ?? `codex://workspace/${opts.workspaceID}`;
    (async () => {
      try {
        await client.connect();
        if (cancelled) {return;}
        if (!initializedRef.current) {
          await client.initialize({
            workspaceID: opts.workspaceID,
            rootURI,
            files: [
              {
                uri: opts.uri,
                languageId: opts.languageId ?? 'go',
                version: versionRef.current,
                text: opts.text,
              },
            ],
          });
          initializedRef.current = true;
        } else {
          client.didOpen({
            uri: opts.uri,
            languageId: opts.languageId ?? 'go',
            version: versionRef.current,
            text: opts.text,
          });
        }
        if (!cancelled) {setState('ready');}
      } catch (err) {
        if (cancelled) {return;}
        setState('error');
        setErrorMessage((err as Error).message);
      }
    })();

    const unsubscribe = client.onDiagnostics(p => {
      if (p.uri === opts.uri) {
        setDiagnostics(p.diagnostics);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
      try {
        client.didClose(opts.uri);
      } catch {
        // best-effort
      }
    };
    // We deliberately do not depend on opts.text — text changes go through
    // the second effect (didChange).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, opts.uri, opts.workspaceID]);

  // Notify on text change.
  useEffect(() => {
    if (!client || state !== 'ready') {return;}
    if (opts.text === lastTextRef.current) {return;}
    lastTextRef.current = opts.text;
    versionRef.current += 1;
    try {
      client.didChange(opts.uri, versionRef.current, [{text: opts.text}]);
    } catch {
      // ignore — server can request resync if needed
    }
  }, [client, state, opts.uri, opts.text]);

  return {state, diagnostics, errorMessage};
}
