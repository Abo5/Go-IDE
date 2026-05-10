import {DevTerminalSession} from '../DevTerminalSession';
import {TerminalEvent} from '../types';

async function collect(
  session: DevTerminalSession,
  expectExitWithin = 1000,
): Promise<TerminalEvent[]> {
  const events: TerminalEvent[] = [];
  const iter = session.events()[Symbol.asyncIterator]();
  const deadline = Date.now() + expectExitWithin;
  while (Date.now() < deadline) {
    const result = await Promise.race<{done: boolean; value: TerminalEvent} | 'timeout'>([
      iter.next() as Promise<{done: boolean; value: TerminalEvent}>,
      new Promise(resolve =>
        setTimeout(() => resolve('timeout' as const), 50),
      ),
    ]);
    if (result === 'timeout') {
      // No more events for now → assume command finished if we already saw exit.
      if (events.find(e => e.type === 'exit')) {return events;}
      continue;
    }
    if (result.done) {return events;}
    events.push(result.value);
    if (result.value.type === 'exit') {return events;}
  }
  return events;
}

describe('DevTerminalSession', () => {
  it('echoes input', async () => {
    const s = new DevTerminalSession();
    await s.execute('echo hello world');
    const events = await collect(s);
    const out = events.find(e => e.type === 'stdout');
    expect(out).toEqual({type: 'stdout', text: 'hello world'});
    expect(events[events.length - 1]).toEqual({type: 'exit', exitCode: 0});
    await s.close();
  });

  it('reports unknown command with exit 127', async () => {
    const s = new DevTerminalSession();
    await s.execute('no-such-cmd');
    const events = await collect(s);
    const unknown = events.find(e => e.type === 'unknownCommand');
    expect(unknown).toBeTruthy();
    expect(events[events.length - 1]).toEqual({type: 'exit', exitCode: 127});
    await s.close();
  });

  it('emits clear event', async () => {
    const s = new DevTerminalSession();
    await s.execute('clear');
    const events = await collect(s);
    expect(events).toContainEqual({type: 'clear'});
    await s.close();
  });

  it('history command lists previous lines', async () => {
    const s = new DevTerminalSession();
    await s.execute('echo one');
    await collect(s);
    await s.execute('echo two');
    await collect(s);
    await s.execute('history');
    const events = await collect(s);
    const stdout = events.filter(e => e.type === 'stdout').map(e => (e as {text: string}).text);
    expect(stdout).toEqual(['echo one', 'echo two']);
    await s.close();
  });

  it('throws when execute called after close', async () => {
    const s = new DevTerminalSession();
    await s.close();
    await expect(s.execute('echo')).rejects.toThrow('session closed');
  });

  it('help lists every built-in command', async () => {
    const s = new DevTerminalSession();
    await s.execute('help');
    const events = await collect(s);
    const stdout = events
      .filter(e => e.type === 'stdout')
      .map(e => (e as {text: string}).text)
      .join('\n');
    // Spot-check a representative subset rather than asserting the
    // full table — adding a new built-in shouldn't break this test.
    expect(stdout).toMatch(/help\s/);
    expect(stdout).toMatch(/ls\s/);
    expect(stdout).toMatch(/cat\s/);
    expect(stdout).toMatch(/version\s/);
    await s.close();
  });

  it('unknown command suggests `help`', async () => {
    const s = new DevTerminalSession();
    await s.execute('foo-bar-baz');
    const events = await collect(s);
    const stderr = events
      .filter(e => e.type === 'stderr')
      .map(e => (e as {text: string}).text);
    expect(stderr.some(t => t.includes('help'))).toBe(true);
    await s.close();
  });

  it('ls / cat / wc / tree work against the injected fs', async () => {
    const fs = {
      cwd: () => '',
      listAll: () => [
        {path: 'main.go', isDirectory: false, sizeBytes: 42},
        {path: 'pkg', isDirectory: true, sizeBytes: 0},
        {path: 'pkg/util.go', isDirectory: false, sizeBytes: 17},
      ],
      read: (path: string): string | null =>
        path === 'main.go'
          ? 'package main\nfunc main() {}\n'
          : path === 'pkg/util.go'
            ? 'package pkg\n'
            : null,
    };
    const s = new DevTerminalSession(fs);

    await s.execute('ls');
    let events = await collect(s);
    let stdout = events.filter(e => e.type === 'stdout').map(e => (e as {text: string}).text);
    expect(stdout.some(t => t.includes('main.go'))).toBe(true);
    expect(stdout.some(t => t.includes('pkg'))).toBe(true);

    await s.execute('cat main.go');
    events = await collect(s);
    stdout = events.filter(e => e.type === 'stdout').map(e => (e as {text: string}).text);
    expect(stdout.join('\n')).toContain('package main');

    await s.execute('wc main.go');
    events = await collect(s);
    stdout = events.filter(e => e.type === 'stdout').map(e => (e as {text: string}).text);
    expect(stdout[0]).toMatch(/3\s+5\s+28\s+main\.go/);

    await s.execute('tree');
    events = await collect(s);
    stdout = events.filter(e => e.type === 'stdout').map(e => (e as {text: string}).text);
    expect(stdout.length).toBeGreaterThanOrEqual(4);

    await s.close();
  });

  it('cat / ls fail gracefully when no fs is wired', async () => {
    const s = new DevTerminalSession(null);
    await s.execute('ls');
    let events = await collect(s);
    expect(events.some(e => e.type === 'stderr')).toBe(true);

    await s.execute('cat foo.go');
    events = await collect(s);
    expect(events[events.length - 1]).toEqual({type: 'exit', exitCode: 1});
    await s.close();
  });

  it('which reports built-ins vs unknown', async () => {
    const s = new DevTerminalSession();
    await s.execute('which echo');
    let events = await collect(s);
    let stdout = events.filter(e => e.type === 'stdout').map(e => (e as {text: string}).text);
    expect(stdout[0]).toContain('echo');

    await s.execute('which nope');
    events = await collect(s);
    expect(events[events.length - 1]).toEqual({type: 'exit', exitCode: 1});
    await s.close();
  });
});
