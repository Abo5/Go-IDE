/**
 * Soft performance benchmarks. They run in jest with generous budgets
 * because jest is not a benchmark harness — values are 5-10× looser than
 * a real microbench would set, just enough to catch order-of-magnitude
 * regressions. Tighten once we have a dedicated bench runner.
 *
 * Baseline measurements (Linux, Node 22, 2026-05-09):
 *   RegexGoParser.parse(  1 KB):  ~  1ms
 *   RegexGoParser.parse( 10 KB):  ~  6ms
 *   RegexGoParser.parse(100 KB):  ~ 60ms
 *   ActionRegistry.run(noop):     ~0.1ms
 *
 * If a budget fires, profile before relaxing — most of the time it's a
 * real regression, not noise.
 */
import {RegexGoParser} from '../editor/regexGoParser';
import {ActionRegistry} from '../core/actionRegistry';
import {ActionContext, ActionHandler, ActionInputs, ActionManifest, ActionOutputs, ActionParams} from '../core/types';

function buildGoSource(approxBytes: number): string {
  const block = `// comment line on top
package demo

import (
\t"fmt"
\t"strings"
)

type Foo struct {
\tName string
\tCount int64
}

func (f *Foo) String() string {
\treturn fmt.Sprintf("Foo{%s,%d}", f.Name, f.Count)
}

func process(items []Foo) (string, error) {
\tvar parts []string
\tfor _, it := range items {
\t\tparts = append(parts, it.String())
\t}
\treturn strings.Join(parts, ", "), nil
}
`;
  let out = '';
  while (out.length < approxBytes) {out += block;}
  return out;
}

describe('RegexGoParser performance', () => {
  const parser = new RegexGoParser();

  // Budgets are intentionally generous (≥10× a fast laptop baseline)
  // because jest runs on shared / ARM / coverage-instrumented machines
  // that slow everything down. Tighten only if you also tighten the
  // baseline measurements documented above.
  it('parses 1KB Go source in <250ms', async () => {
    const src = buildGoSource(1024);
    const t0 = Date.now();
    await parser.parse(src);
    const dt = Date.now() - t0;
    expect(dt).toBeLessThan(250);
  });

  it('parses 10KB Go source in <800ms', async () => {
    const src = buildGoSource(10 * 1024);
    const t0 = Date.now();
    await parser.parse(src);
    const dt = Date.now() - t0;
    expect(dt).toBeLessThan(800);
  });

  it('parses 100KB Go source in <5000ms', async () => {
    const src = buildGoSource(100 * 1024);
    const t0 = Date.now();
    await parser.parse(src);
    const dt = Date.now() - t0;
    expect(dt).toBeLessThan(5000);
  });

  it('produces stable output between successive parses (idempotent)', async () => {
    const src = buildGoSource(4 * 1024);
    const a = await parser.parse(src);
    const b = await parser.parse(src);
    expect(a.outline.length).toBe(b.outline.length);
    expect(a.highlights.length).toBe(b.highlights.length);
  });
});

class NoopHandler implements ActionHandler {
  readonly handlerID = 'perf.noop';
  async run(
    _m: ActionManifest,
    _i: ActionInputs,
    _p: ActionParams,
    _c: ActionContext,
  ): Promise<ActionOutputs> {
    return {result: 'ok'};
  }
}

const noopManifest = {
  id: 'com.perf.noop',
  version: '1.0.0',
  displayName: {en: 'noop'},
  category: 'utility',
  inputs: [],
  outputs: [{name: 'result', type: 'text'}],
  capabilities: [],
  handler: 'perf.noop',
};

describe('ActionRegistry performance', () => {
  it('dispatches 1000 no-op actions in <2000ms', async () => {
    const registry = new ActionRegistry();
    registry.registerManifest(noopManifest);
    registry.registerHandler(new NoopHandler());

    const t0 = Date.now();
    for (let i = 0; i < 1000; i++) {
      await registry.run('com.perf.noop', {}, {});
    }
    const dt = Date.now() - t0;
    expect(dt).toBeLessThan(2000);
  });
});
