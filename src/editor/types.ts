/**
 * Editor types — TypeScript mirror of the Swift `EditorKit` types.
 * Field names and shapes match exactly so a future native bridge can
 * cross-serialize without translation.
 */

export interface OffsetRange {
  start: number;
  end: number;
}

export type HighlightKind =
  | 'keyword'
  | 'type'
  | 'function'
  | 'variable'
  | 'constant'
  | 'string'
  | 'stringEscape'
  | 'number'
  | 'comment'
  | 'operatorSymbol'
  | 'punctuation'
  | 'attribute';

export interface Highlight {
  range: OffsetRange;
  kind: HighlightKind;
}

export type OutlineSymbolKind =
  | 'package'
  | 'function'
  | 'method'
  | 'typeStruct'
  | 'typeInterface'
  | 'typeAlias'
  | 'constant'
  | 'variable';

export interface OutlineSymbol {
  name: string;
  kind: OutlineSymbolKind;
  range: OffsetRange;
  nameRange: OffsetRange;
  receiver?: string;
}

export type DiagnosticSeverity = 'error' | 'warning' | 'info' | 'hint';

export interface SyntaxDiagnostic {
  range: OffsetRange;
  severity: DiagnosticSeverity;
  message: string;
}

export interface SyntaxTree {
  highlights: readonly Highlight[];
  outline: readonly OutlineSymbol[];
  diagnostics: readonly SyntaxDiagnostic[];
  language: string;
}

export interface SyntaxParser {
  readonly language: string;
  parse(source: string): Promise<SyntaxTree>;
}

export function emptyTree(language: string): SyntaxTree {
  return {highlights: [], outline: [], diagnostics: [], language};
}
