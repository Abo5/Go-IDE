import {CodexTerminalNative, NativeTerminalEvent} from '../native/types';
import {ITerminalSession, TerminalEvent} from './types';

/**
 * Drives a `TerminalKit.TerminalSession` over the native bridge. Events
 * are polled on a fixed cadence; `close()` ends the polling loop.
 */
export class RemoteTerminalSession implements ITerminalSession {
  private readonly bridge: CodexTerminalNative;
  readonly sessionID: string;
  private pollIntervalMs: number;
  private closed = false;

  constructor(
    bridge: CodexTerminalNative,
    sessionID: string,
    opts: {pollIntervalMs?: number} = {},
  ) {
    this.bridge = bridge;
    this.sessionID = sessionID;
    this.pollIntervalMs = opts.pollIntervalMs ?? 50;
  }

  static async start(
    bridge: CodexTerminalNative,
    workspaceID: string | null,
    opts: {pollIntervalMs?: number} = {},
  ): Promise<RemoteTerminalSession> {
    const sessionID = await bridge.startSession(workspaceID);
    return new RemoteTerminalSession(bridge, sessionID, opts);
  }

  async execute(line: string): Promise<void> {
    if (this.closed) {throw new Error('session closed');}
    await this.bridge.executeCommand(this.sessionID, line);
  }

  async cancel(): Promise<void> {
    if (this.closed) {return;}
    await this.bridge.cancel(this.sessionID);
  }

  async close(): Promise<void> {
    if (this.closed) {return;}
    this.closed = true;
    try {
      await this.bridge.closeSession(this.sessionID);
    } catch {
      // best-effort
    }
  }

  events(): AsyncIterable<TerminalEvent> {
    const session: RemoteTerminalSession = this;
    return {
      [Symbol.asyncIterator](): AsyncIterator<TerminalEvent> {
        return {
          async next(): Promise<IteratorResult<TerminalEvent>> {
            // Drain until we see something or the session closes.

            while (true) {
              if (session.closed) {return {done: true, value: undefined};}
              const drained = await session.bridge.pollEvents(session.sessionID);
              for (const raw of drained) {
                const evt = mapEvent(raw);
                if (evt) {
                  // Buffer extra events for subsequent next() calls.
                  bufferTail(session, drained);
                  return {done: false, value: evt};
                }
              }
              if (session.tail.length > 0) {
                const next = session.tail.shift()!;
                const evt = mapEvent(next);
                if (evt) {return {done: false, value: evt};}
              }
              await wait(session.pollIntervalMs);
            }
          },
        };
      },
    };
  }

  /** @internal — used by the iterator to keep extra events for next ticks. */
  tail: NativeTerminalEvent[] = [];
}

function bufferTail(
  session: RemoteTerminalSession,
  drained: readonly NativeTerminalEvent[],
): void {
  if (drained.length > 1) {
    session.tail.push(...drained.slice(1));
  }
}

function mapEvent(raw: NativeTerminalEvent): TerminalEvent | null {
  switch (raw.type) {
    case 'stdout':
      return {type: 'stdout', text: raw.text ?? ''};
    case 'stderr':
      return {type: 'stderr', text: raw.text ?? ''};
    case 'clear':
      return {type: 'clear'};
    case 'exit':
      return {type: 'exit', exitCode: raw.exitCode ?? 0};
    case 'parseError':
      return {type: 'parseError', text: raw.text ?? '', position: raw.position};
    case 'unknownCommand':
      return {type: 'unknownCommand', text: raw.text ?? ''};
    default:
      return null;
  }
}

function wait(ms: number): Promise<void> {
  return new Promise<void>(r => setTimeout(r, ms));
}
