import {ITerminalSession, TerminalEvent} from './types';

/**
 * Minimal filesystem access surface the dev terminal can use to make
 * `ls` / `cat` / `pwd` actually do something on Android (where the
 * RemoteTerminalSession isn't available). Decoupled from
 * `WorkspaceStore` so the terminal session stays testable.
 */
export interface TerminalFS {
  /** Current working dir relative to the workspace root (no leading slash). */
  cwd(): string;
  /** Returns all paths in the workspace (relative). */
  listAll(): readonly {path: string; isDirectory: boolean; sizeBytes: number}[];
  /** Reads a file; returns null if missing or is a directory. */
  read(path: string): string | null;
}

/**
 * Built-in command registry. Kept tiny on purpose — per ADR-0002 we
 * are NOT building a Linux emulator; we ship a closed list of
 * commands a developer expects in a code-editor terminal. Adding a
 * new command means adding a row here and a case in the switch.
 */
const HELP_TABLE: ReadonlyArray<{cmd: string; help: string}> = [
  {cmd: 'help',    help: 'list every built-in command'},
  {cmd: 'clear',   help: 'clear the screen'},
  {cmd: 'history', help: 'show command history (this session)'},
  {cmd: 'echo',    help: 'print arguments back'},
  {cmd: 'pwd',     help: 'print working directory'},
  {cmd: 'ls',      help: 'list files in the active project'},
  {cmd: 'cat',     help: 'print file contents (cat <path>)'},
  {cmd: 'wc',      help: 'count lines / words / bytes (wc <path>)'},
  {cmd: 'tree',    help: 'show project structure as a tree'},
  {cmd: 'whoami',  help: 'show the current user'},
  {cmd: 'date',    help: 'show the current local date'},
  {cmd: 'version', help: 'show app + runtime versions'},
  {cmd: 'which',   help: 'show which built-in implements a command'},
];

const APP_VERSION = '0.1.0'; // bump in lockstep with android/app/build.gradle

export class DevTerminalSession implements ITerminalSession {
  readonly sessionID = `dev_${Math.random().toString(36).slice(2, 10)}`;
  private readonly history: string[] = [];
  private readonly buffer: TerminalEvent[] = [];
  private readonly waiters: Array<(evt: TerminalEvent | null) => void> = [];
  private closed = false;

  constructor(private readonly fs: TerminalFS | null = null) {}

  async execute(line: string): Promise<void> {
    if (this.closed) {throw new Error('session closed');}
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      this.emit({type: 'exit', exitCode: 0});
      return;
    }
    this.history.push(trimmed);

    const [cmd, ...args] = trimmed.split(/\s+/);
    switch (cmd) {
      case 'help':
        this.runHelp();
        break;
      case 'clear':
        this.emit({type: 'clear'});
        this.emit({type: 'exit', exitCode: 0});
        return;
      case 'history':
        for (const h of this.history.slice(0, -1)) {
          this.emit({type: 'stdout', text: h});
        }
        this.emit({type: 'exit', exitCode: 0});
        return;
      case 'echo':
        this.emit({type: 'stdout', text: args.join(' ')});
        break;
      case 'pwd':
        this.emit({type: 'stdout', text: this.fs ? `/${this.fs.cwd()}` : '/'});
        break;
      case 'ls':
        this.runLs();
        break;
      case 'cat':
        if (args.length === 0) {
          this.emit({type: 'stderr', text: 'cat: missing operand (try `cat <path>`)'});
          this.emit({type: 'exit', exitCode: 2});
          return;
        }
        this.runCat(args[0]);
        break;
      case 'wc':
        if (args.length === 0) {
          this.emit({type: 'stderr', text: 'wc: missing operand (try `wc <path>`)'});
          this.emit({type: 'exit', exitCode: 2});
          return;
        }
        this.runWc(args[0]);
        break;
      case 'tree':
        this.runTree();
        break;
      case 'whoami':
        this.emit({type: 'stdout', text: 'codex'});
        break;
      case 'date':
        this.emit({type: 'stdout', text: new Date().toString()});
        break;
      case 'version':
        this.emit({type: 'stdout', text: `codex ${APP_VERSION}`});
        this.emit({type: 'stdout', text: `node-like JS runtime: hermes`});
        this.emit({type: 'stdout', text: `terminal: dev (in-process)`});
        break;
      case 'which':
        this.runWhich(args[0]);
        break;
      default:
        this.emit({type: 'unknownCommand', text: cmd});
        this.emit({
          type: 'stderr',
          text: 'try `help` to see available commands.',
        });
        this.emit({type: 'exit', exitCode: 127});
        return;
    }
    this.emit({type: 'exit', exitCode: 0});
  }

  async cancel(): Promise<void> {}

  async close(): Promise<void> {
    if (this.closed) {return;}
    this.closed = true;
    while (this.waiters.length) {this.waiters.shift()!(null);}
  }

  events(): AsyncIterable<TerminalEvent> {
    return {
      [Symbol.asyncIterator]: () => ({
        next: () => this.nextEvent(),
      }),
    };
  }

  // --- builtin runners ------------------------------------------------

  private runHelp(): void {
    this.emit({type: 'stdout', text: 'codex terminal — built-in commands:'});
    this.emit({type: 'stdout', text: ''});
    for (const {cmd, help} of HELP_TABLE) {
      this.emit({type: 'stdout', text: `  ${cmd.padEnd(10)} ${help}`});
    }
    this.emit({type: 'stdout', text: ''});
    this.emit({
      type: 'stdout',
      text: 'this is NOT a Linux shell — only the listed commands are available.',
    });
  }

  private runLs(): void {
    if (!this.fs) {
      this.emit({type: 'stderr', text: 'ls: no project active. open a project first.'});
      return;
    }
    const cwd = this.fs.cwd();
    const all = this.fs.listAll();
    const inDir = all.filter(f => isImmediateChild(f.path, cwd));
    if (inDir.length === 0) {
      this.emit({type: 'stdout', text: '(empty)'});
      return;
    }
    for (const f of inDir.sort((a, b) => a.path.localeCompare(b.path))) {
      const name = basename(f.path);
      const tag = f.isDirectory ? 'd' : '-';
      const size = f.isDirectory ? '   -' : String(f.sizeBytes).padStart(4);
      this.emit({type: 'stdout', text: `${tag}  ${size}  ${name}`});
    }
  }

  private runCat(path: string): void {
    if (!this.fs) {
      this.emit({type: 'stderr', text: 'cat: no project active.'});
      this.emit({type: 'exit', exitCode: 1});
      return;
    }
    const content = this.fs.read(resolveRelative(path, this.fs.cwd()));
    if (content === null) {
      this.emit({type: 'stderr', text: `cat: ${path}: no such file`});
      this.emit({type: 'exit', exitCode: 1});
      return;
    }
    for (const line of content.split('\n')) {
      this.emit({type: 'stdout', text: line});
    }
  }

  private runWc(path: string): void {
    if (!this.fs) {
      this.emit({type: 'stderr', text: 'wc: no project active.'});
      this.emit({type: 'exit', exitCode: 1});
      return;
    }
    const content = this.fs.read(resolveRelative(path, this.fs.cwd()));
    if (content === null) {
      this.emit({type: 'stderr', text: `wc: ${path}: no such file`});
      this.emit({type: 'exit', exitCode: 1});
      return;
    }
    const lines = content === '' ? 0 : content.split('\n').length;
    const words = content.trim() === '' ? 0 : content.trim().split(/\s+/).length;
    const bytes = content.length;
    this.emit({type: 'stdout', text: `${lines}\t${words}\t${bytes}\t${path}`});
  }

  private runTree(): void {
    if (!this.fs) {
      this.emit({type: 'stderr', text: 'tree: no project active.'});
      return;
    }
    const all = this.fs.listAll().slice().sort((a, b) => a.path.localeCompare(b.path));
    if (all.length === 0) {
      this.emit({type: 'stdout', text: '(empty)'});
      return;
    }
    this.emit({type: 'stdout', text: '.'});
    for (const f of all) {
      const depth = f.path.split('/').length - 1;
      const indent = '  '.repeat(depth);
      const name = basename(f.path) + (f.isDirectory ? '/' : '');
      this.emit({type: 'stdout', text: `${indent}└─ ${name}`});
    }
  }

  private runWhich(cmd?: string): void {
    if (!cmd) {
      this.emit({type: 'stderr', text: 'which: missing operand'});
      this.emit({type: 'exit', exitCode: 2});
      return;
    }
    const found = HELP_TABLE.some(h => h.cmd === cmd);
    if (found) {
      this.emit({type: 'stdout', text: `${cmd}: built-in`});
    } else {
      this.emit({type: 'stderr', text: `${cmd}: not found`});
      this.emit({type: 'exit', exitCode: 1});
    }
  }

  // --- iterator plumbing ---------------------------------------------

  private nextEvent(): Promise<IteratorResult<TerminalEvent>> {
    return new Promise(resolve => {
      const tryDeliver = () => {
        if (this.buffer.length > 0) {
          resolve({done: false, value: this.buffer.shift()!});
          return true;
        }
        if (this.closed) {
          resolve({done: true, value: undefined});
          return true;
        }
        return false;
      };
      if (tryDeliver()) {return;}
      this.waiters.push(evt => {
        if (evt === null) {resolve({done: true, value: undefined});}
        else {resolve({done: false, value: evt});}
      });
    });
  }

  private emit(event: TerminalEvent): void {
    if (this.waiters.length > 0) {
      const w = this.waiters.shift()!;
      w(event);
    } else {
      this.buffer.push(event);
    }
  }
}

// --- helpers ---------------------------------------------------------

function basename(p: string): string {
  const parts = p.split('/');
  return parts[parts.length - 1];
}

function isImmediateChild(path: string, cwd: string): boolean {
  if (cwd === '') {
    // root: only files without a "/" are immediate children
    return !path.includes('/');
  }
  if (!path.startsWith(`${cwd}/`)) {return false;}
  const rel = path.slice(cwd.length + 1);
  return !rel.includes('/');
}

function resolveRelative(arg: string, cwd: string): string {
  if (arg.startsWith('/')) {return arg.slice(1);}
  if (cwd === '') {return arg;}
  return `${cwd}/${arg}`;
}
