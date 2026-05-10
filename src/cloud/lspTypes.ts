/**
 * Minimal LSP types used by the client. We don't need the full schema —
 * just the messages we send and receive. Fields follow the LSP 3.17 spec.
 */

export interface LSPPosition {
  line: number;
  character: number;
}

export interface LSPRange {
  start: LSPPosition;
  end: LSPPosition;
}

export interface LSPLocation {
  uri: string;
  range: LSPRange;
}

export interface LSPTextDocumentItem {
  uri: string;
  languageId: string;
  version: number;
  text: string;
}

export interface LSPVersionedTextDocumentIdentifier {
  uri: string;
  version: number;
}

export interface LSPTextDocumentContentChangeEvent {
  /** Empty range means full-document replace. */
  range?: LSPRange;
  text: string;
}

export type LSPDiagnosticSeverity = 1 | 2 | 3 | 4; // Error, Warning, Information, Hint

export interface LSPDiagnostic {
  range: LSPRange;
  severity?: LSPDiagnosticSeverity;
  source?: string;
  message: string;
  code?: string | number;
}

export interface LSPCompletionItem {
  label: string;
  kind?: number;
  detail?: string;
  documentation?: string | {kind: 'markdown' | 'plaintext'; value: string};
  insertText?: string;
}

export interface LSPCompletionList {
  isIncomplete: boolean;
  items: readonly LSPCompletionItem[];
}

/** Notification published by the server: textDocument/publishDiagnostics. */
export interface LSPPublishDiagnosticsParams {
  uri: string;
  version?: number;
  diagnostics: readonly LSPDiagnostic[];
}
