import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';

/**
 * Bridge to `CodexShellNative`. Phase 1 of ADR-0008: spawns
 * `/system/bin/sh` (Android mksh) inside the Codex process. No PTY
 * yet, no Termux bootstrap. The full Termux userland (with `go`,
 * `pkg`, etc.) lands in Phase 2.
 *
 * Each session is identified by a numeric `sessionId` from `start()`.
 * The native side fans out three event types — stdout, stderr, exit
 * — via `DeviceEventEmitter`, keyed by sessionId so multiple parallel
 * sessions don't collide.
 */
export interface CodexShellNative {
  start(workdir: string | null): Promise<number>;
  write(sessionId: number, data: string): Promise<void>;
  close(sessionId: number): Promise<void>;
}

export interface ShellEvent {
  sessionId: number;
  /** stdout/stderr only */
  text?: string;
  /** exit only */
  exitCode?: number;
}

export interface EmbeddedShellHandle {
  sessionId: number;
  send(line: string): Promise<void>;
  close(): Promise<void>;
  /** Subscribe to stdout. Returns the unsubscribe fn. */
  onStdout(cb: (text: string) => void): () => void;
  onStderr(cb: (text: string) => void): () => void;
  onExit(cb: (code: number) => void): () => void;
}

function getModule(): CodexShellNative | null {
  if (Platform.OS !== 'android') {
    return null;
  }
  const mod = (NativeModules ?? {}).CodexShellNative as
    | CodexShellNative
    | undefined;
  return mod ?? null;
}

export function isEmbeddedShellAvailable(): boolean {
  return getModule() !== null;
}

/**
 * Starts an embedded shell. Returns a handle with send/close + event
 * subscriptions. The shell is the Android system `/system/bin/sh`
 * (mksh on AOSP-derived ROMs); commands available are whatever lives
 * under `/system/bin/` on the device.
 *
 * Throws on iOS because the iSH-based equivalent isn't shipped yet
 * (ADR-0008 Phase 3).
 */
export async function startEmbeddedShell(
  options: {workdir?: string} = {},
): Promise<EmbeddedShellHandle> {
  const mod = getModule();
  if (!mod) {
    throw new Error(
      'embedded_shell_unsupported: only Android Phase 1 is wired in this build',
    );
  }
  const sessionId = await mod.start(options.workdir ?? null);

  const subscribe = (
    event: 'codex.shell.stdout' | 'codex.shell.stderr' | 'codex.shell.exit',
    handler: (e: ShellEvent) => void,
  ): (() => void) => {
    const sub = DeviceEventEmitter.addListener(event, (raw: ShellEvent) => {
      if (raw.sessionId === sessionId) handler(raw);
    });
    return () => sub.remove();
  };

  return {
    sessionId,
    send: line => mod.write(sessionId, line),
    close: () => mod.close(sessionId),
    onStdout: cb => subscribe('codex.shell.stdout', e => cb(e.text ?? '')),
    onStderr: cb => subscribe('codex.shell.stderr', e => cb(e.text ?? '')),
    onExit: cb =>
      subscribe('codex.shell.exit', e => cb(e.exitCode ?? -1)),
  };
}
