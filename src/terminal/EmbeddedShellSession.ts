import {ITerminalSession, TerminalEvent} from './types';
import {EmbeddedShellHandle, startEmbeddedShell} from '../native/embeddedShell';

/**
 * Real-shell terminal session backed by the embedded
 * `/system/bin/sh` on Android (ADR-0008 Phase 1). Implements the same
 * `ITerminalSession` contract as the legacy `DevTerminalSession` so
 * the UI doesn't care which one it's talking to.
 *
 * Behaviour vs the dev session:
 *   - `execute(line)` no longer matches a closed registry — every
 *     line goes verbatim to the shell.
 *   - The events stream is unbounded. The session stays alive
 *     between commands; `exit` is only emitted when the user types
 *     `exit` or the process dies.
 *   - There is no per-command "exitCode" event. We emit a synthetic
 *     `exit 0` after each command so the existing UI's "command
 *     finished" detection keeps working — at the cost of not
 *     surfacing the real exit code per command. Phase 2 (PTY) will
 *     fix this with proper command boundaries.
 */
export class EmbeddedShellSession implements ITerminalSession {
  readonly sessionID: string;
  private handle: EmbeddedShellHandle | null = null;
  private buffer: TerminalEvent[] = [];
  private waiters: Array<(evt: TerminalEvent | null) => void> = [];
  private closed = false;
  private unsubs: Array<() => void> = [];

  constructor(private readonly workdir: string | null = null) {
    // Pre-mint an ID so callers can reference the session before the
    // start() promise resolves.
    this.sessionID = `embedded_${Math.random().toString(36).slice(2, 10)}`;
  }

  async ensureStarted(): Promise<void> {
    if (this.handle) return;
    const h = await startEmbeddedShell({
      workdir: this.workdir ?? undefined,
    });
    this.handle = h;
    this.unsubs.push(h.onStdout(text => this.emit({type: 'stdout', text})));
    this.unsubs.push(h.onStderr(text => this.emit({type: 'stderr', text})));
    this.unsubs.push(
      h.onExit(code => {
        this.emit({type: 'exit', exitCode: code});
        // After the shell exits, no more output will arrive — close
        // the iterator so the UI stops waiting.
        void this.close();
      }),
    );
  }

  async execute(line: string): Promise<void> {
    if (this.closed) throw new Error('session closed');
    await this.ensureStarted();
    if (!this.handle) return;
    if (line.trim().length === 0) {
      this.emit({type: 'exit', exitCode: 0});
      return;
    }
    await this.handle.send(line);
    // mksh doesn't emit a per-command boundary; we cheat by sending a
    // `printf` marker after the command so the UI knows the command
    // has finished and the next prompt is up. Encoded as a stderr
    // line because stdout is reserved for command output.
    const marker = `__codex_done_${Date.now()}__`;
    await this.handle.send(`printf '%s\\n' '${marker}' 1>&2`);
    // Wait for the marker on stderr; that's the synthetic exit
    // signal. We register a one-shot listener via the buffer.
    await this.waitForMarker(marker);
    this.emit({type: 'exit', exitCode: 0});
  }

  async cancel(): Promise<void> {
    // No SIGINT support yet. Closing the session is the only kill
    // path until Phase 2's PTY layer.
    await this.close();
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    for (const u of this.unsubs.splice(0)) {
      try {
        u();
      } catch {/* */}
    }
    if (this.handle) {
      try {
        await this.handle.close();
      } catch {/* */}
      this.handle = null;
    }
    while (this.waiters.length) this.waiters.shift()!(null);
  }

  events(): AsyncIterable<TerminalEvent> {
    return {
      [Symbol.asyncIterator]: () => ({
        next: () => this.nextEvent(),
      }),
    };
  }

  // --- internal -------------------------------------------------------

  private waitForMarker(marker: string): Promise<void> {
    return new Promise(resolve => {
      const check = () => {
        for (let i = 0; i < this.buffer.length; i++) {
          const e = this.buffer[i];
          if (e.type === 'stderr' && e.text?.includes(marker)) {
            // Strip the marker line so the UI doesn't show it.
            this.buffer.splice(i, 1);
            resolve();
            return true;
          }
        }
        return false;
      };
      if (check()) return;
      // Poll the buffer at 50 ms — cheap enough for interactive
      // shells. The pump runs only while a command is in flight.
      const timer = setInterval(() => {
        if (this.closed || check()) {
          clearInterval(timer);
          resolve();
        }
      }, 50);
    });
  }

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
      if (tryDeliver()) return;
      this.waiters.push(evt => {
        if (evt === null) resolve({done: true, value: undefined});
        else resolve({done: false, value: evt});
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
