import {RegexGoParser} from '../regexGoParser';

describe('RegexGoParser', () => {
  const parser = new RegexGoParser();

  it('highlights keywords', async () => {
    const tree = await parser.parse('package main\nfunc Hello() {}');
    const kinds = new Set(tree.highlights.map(h => h.kind));
    expect(kinds.has('keyword')).toBe(true);
  });

  it('highlights strings', async () => {
    const tree = await parser.parse('package main; var s = "hello"');
    expect(tree.highlights.some(h => h.kind === 'string')).toBe(true);
  });

  it('highlights line comments', async () => {
    const tree = await parser.parse('// a comment\nfunc f() {}');
    expect(tree.highlights.some(h => h.kind === 'comment')).toBe(true);
  });

  it('highlights block comments spanning lines', async () => {
    const tree = await parser.parse('/* multi\nline */ func f() {}');
    expect(tree.highlights.some(h => h.kind === 'comment')).toBe(true);
  });

  it('highlights numbers', async () => {
    const tree = await parser.parse('var x = 42; var y = 3.14; var z = 0xFF');
    const numbers = tree.highlights.filter(h => h.kind === 'number');
    expect(numbers.length).toBeGreaterThanOrEqual(3);
  });

  it('does not highlight keywords inside strings', async () => {
    const tree = await parser.parse('var x = "func not a keyword"');
    const strings = tree.highlights.filter(h => h.kind === 'string');
    expect(strings).toHaveLength(1);
    const s = strings[0];
    const keywords = tree.highlights.filter(h => h.kind === 'keyword');
    for (const kw of keywords) {
      const overlap =
        kw.range.start >= s.range.start && kw.range.end <= s.range.end;
      expect(overlap).toBe(false);
    }
  });

  it('extracts package, function, method, struct, interface', async () => {
    const src = `package demo

type Foo struct {
    X int
}

type Bar interface {
    Do() error
}

func Hello() {}

func (f *Foo) String() string { return "" }
`;
    const tree = await parser.parse(src);
    const names = tree.outline.map(o => o.name);
    expect(names).toEqual(expect.arrayContaining(['demo', 'Foo', 'Bar', 'Hello', 'String']));
    const stringSym = tree.outline.find(o => o.name === 'String');
    expect(stringSym?.kind).toBe('method');
    expect(stringSym?.receiver).toBe('Foo');
    const helloSym = tree.outline.find(o => o.name === 'Hello');
    expect(helloSym?.kind).toBe('function');
    const fooSym = tree.outline.find(o => o.name === 'Foo');
    expect(fooSym?.kind).toBe('typeStruct');
    const barSym = tree.outline.find(o => o.name === 'Bar');
    expect(barSym?.kind).toBe('typeInterface');
  });

  it('reports unbalanced braces', async () => {
    const tree = await parser.parse('func f() { if true {');
    const warns = tree.diagnostics.filter(d => d.severity === 'warning');
    expect(warns.length).toBeGreaterThan(0);
  });

  it('reports mixed tabs and spaces', async () => {
    const tree = await parser.parse('func f() {\n\t  return\n}');
    const infos = tree.diagnostics.filter(d => d.severity === 'info');
    expect(infos.length).toBeGreaterThan(0);
  });

  it('parses an empty source without throwing', async () => {
    const tree = await parser.parse('');
    expect(tree.highlights).toEqual([]);
    expect(tree.outline).toEqual([]);
  });
});
