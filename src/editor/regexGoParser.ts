import {
  Highlight,
  HighlightKind,
  OutlineSymbol,
  OutlineSymbolKind,
  SyntaxDiagnostic,
  SyntaxParser,
  SyntaxTree,
} from './types';

const GO_KEYWORDS = [
  'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else',
  'fallthrough', 'for', 'func', 'go', 'goto', 'if', 'import', 'interface',
  'map', 'package', 'range', 'return', 'select', 'struct', 'switch', 'type',
  'var', 'true', 'false', 'nil', 'iota',
];

const GO_BUILTIN_TYPES = [
  'any', 'bool', 'byte', 'complex64', 'complex128', 'error', 'float32',
  'float64', 'int', 'int8', 'int16', 'int32', 'int64', 'rune', 'string',
  'uint', 'uint8', 'uint16', 'uint32', 'uint64', 'uintptr',
];

/**
 * TS mirror of `swift-packages/EditorKit/Sources/EditorKit/RegexGoParser.swift`.
 * Same passes, same test goldens. Used on the JS path until the iOS native
 * bridge is wired (and then for non-iOS dev environments forever).
 */
export class RegexGoParser implements SyntaxParser {
  readonly language = 'go';

  async parse(source: string): Promise<SyntaxTree> {
    const highlights: Highlight[] = [];
    let masked = source;

    masked = applyAndMask(masked, /\/\*[\s\S]*?\*\//g, 'comment', highlights);
    masked = applyAndMask(masked, /\/\/[^\n]*/g, 'comment', highlights);
    masked = applyAndMask(masked, /`[^`]*`/g, 'string', highlights);
    masked = applyAndMask(
      masked,
      /"(?:\\.|[^"\\\n])*"/g,
      'string',
      highlights,
    );
    masked = applyAndMask(
      masked,
      /'(?:\\.|[^'\\\n])*'/g,
      'string',
      highlights,
    );
    masked = applyAndMask(
      masked,
      /\b(?:0[xX][0-9A-Fa-f_]+|0[oO][0-7_]+|0[bB][01_]+|[0-9][0-9_]*(?:\.[0-9_]*)?(?:[eE][+-]?[0-9_]+)?)\b/g,
      'number',
      highlights,
    );
    for (const kw of GO_KEYWORDS) {
      masked = applyAndMask(
        masked,
        new RegExp(`\\b${kw}\\b`, 'g'),
        'keyword',
        highlights,
      );
    }
    for (const ty of GO_BUILTIN_TYPES) {
      masked = applyAndMask(
        masked,
        new RegExp(`\\b${ty}\\b`, 'g'),
        'type',
        highlights,
      );
    }
    emitMatches(masked, /[{}()[\];,]/g, 'punctuation', highlights);
    emitMatches(
      masked,
      /[=]=|!=|<=|>=|&&|\|\||<<|>>|:=|->|\.\.\.|[+\-*/%<>=!&|^~]/g,
      'operatorSymbol',
      highlights,
    );

    const outline = extractOutline(source);
    const diagnostics = simpleDiagnostics(source);
    return {
      highlights: canonical(highlights),
      outline,
      diagnostics,
      language: this.language,
    };
  }
}

function canonical(highlights: Highlight[]): readonly Highlight[] {
  return [...highlights].sort((a, b) => {
    if (a.range.start !== b.range.start) {return a.range.start - b.range.start;}
    return b.range.end - a.range.end;
  });
}

function applyAndMask(
  source: string,
  pattern: RegExp,
  kind: HighlightKind,
  out: Highlight[],
): string {
  // Pattern must be global; ensure caller passed `g` flag.
  const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
  let masked = source;
  let m: RegExpExecArray | null;
  while ((m = re.exec(masked)) !== null) {
    if (m[0].length === 0) {
      // Avoid zero-width infinite loop.
      re.lastIndex++;
      continue;
    }
    const start = m.index;
    const end = start + m[0].length;
    out.push({range: {start, end}, kind});
    // Mask: replace covered chars with spaces (preserves length + offsets).
    masked =
      masked.slice(0, start) +
      ' '.repeat(end - start) +
      masked.slice(end);
    re.lastIndex = end;
  }
  return masked;
}

function emitMatches(
  source: string,
  pattern: RegExp,
  kind: HighlightKind,
  out: Highlight[],
): void {
  const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    const start = m.index;
    const end = start + m[0].length;
    out.push({range: {start, end}, kind});
  }
}

function extractOutline(source: string): readonly OutlineSymbol[] {
  const symbols: OutlineSymbol[] = [];

  // package <name>
  const pkgRe = /^[ \t]*package[ \t]+([A-Za-z_][A-Za-z0-9_]*)/gm;
  let m: RegExpExecArray | null;
  while ((m = pkgRe.exec(source)) !== null) {
    const nameStart = m.index + m[0].indexOf(m[1]);
    symbols.push({
      name: m[1],
      kind: 'package',
      range: {start: m.index, end: m.index + m[0].length},
      nameRange: {start: nameStart, end: nameStart + m[1].length},
    });
  }

  // func [(recv *Type)] Name(
  const funcRe =
    /^[ \t]*func[ \t]+(?:\(\s*\w+\s+\*?(\w+)\s*\)[ \t]+)?(\w+)[ \t]*\(/gm;
  while ((m = funcRe.exec(source)) !== null) {
    const receiver = m[1];
    const name = m[2];
    const nameLocal = m[0].lastIndexOf(name);
    const nameStart = m.index + nameLocal;
    symbols.push({
      name,
      kind: receiver ? 'method' : 'function',
      range: {start: m.index, end: m.index + m[0].length},
      nameRange: {start: nameStart, end: nameStart + name.length},
      receiver,
    });
  }

  // type Name struct|interface|=
  const typeRe = /^[ \t]*type[ \t]+(\w+)[ \t]+(struct|interface|=)/gm;
  while ((m = typeRe.exec(source)) !== null) {
    const name = m[1];
    const kindWord = m[2];
    const kind: OutlineSymbolKind =
      kindWord === 'struct'
        ? 'typeStruct'
        : kindWord === 'interface'
          ? 'typeInterface'
          : 'typeAlias';
    const nameLocal = m[0].indexOf(name, m[0].indexOf('type') + 4);
    const nameStart = m.index + nameLocal;
    symbols.push({
      name,
      kind,
      range: {start: m.index, end: m.index + m[0].length},
      nameRange: {start: nameStart, end: nameStart + name.length},
    });
  }

  return symbols.sort((a, b) => a.range.start - b.range.start);
}

function simpleDiagnostics(source: string): readonly SyntaxDiagnostic[] {
  const out: SyntaxDiagnostic[] = [];

  // Brace balance.
  let opens = 0;
  let closes = 0;
  for (const c of source) {
    if (c === '{') {opens++;}
    else if (c === '}') {closes++;}
  }
  if (opens !== closes) {
    const len = source.length;
    out.push({
      range: {start: Math.max(0, len - 1), end: len},
      severity: 'warning',
      message: `Unbalanced braces: ${opens} opening vs ${closes} closing`,
    });
  }

  // Mixed tabs/spaces in the same line.
  let offset = 0;
  for (const line of source.split('\n')) {
    if (line.includes('\t ') || line.includes(' \t')) {
      out.push({
        range: {start: offset, end: offset + line.length},
        severity: 'info',
        message: 'Mixed tabs and spaces on this line — gofmt will rewrite',
      });
    }
    offset += line.length + 1;
  }
  return out;
}
