/**
 * Cross-platform terminal session API. The iOS path drives `TerminalKit`
 * via the native bridge; the dev path runs a small JS-side mock so the
 * UI can be developed and tested on Linux/web.
 *
 * Both implementations emit the same `TerminalEvent` shape so screens
 * don't branch on platform.
 */

export type TerminalEvent =
  | {type: 'stdout'; text: string}
  | {type: 'stderr'; text: string}
  | {type: 'clear'}
  | {type: 'exit'; exitCode: number}
  | {type: 'parseError'; text: string; position?: number}
  | {type: 'unknownCommand'; text: string};

export interface ITerminalSession {
  readonly sessionID: string;
  /** Submits a command. Resolves once the native side has accepted it. */
  execute(line: string): Promise<void>;
  /** Async iterable of events. Iteration ends when the session closes. */
  events(): AsyncIterable<TerminalEvent>;
  cancel(): Promise<void>;
  close(): Promise<void>;
}
