import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';

/**
 * Bridge wrapper for `CodexTermuxNative` (Android only). Lets the JS
 * layer:
 *   - check whether the Termux app is installed
 *   - launch Termux's main activity (or fall back to the F-Droid
 *     install page)
 *   - dispatch a `RUN_COMMAND` intent (fire-and-forget, runs in a
 *     visible Termux session)
 *   - dispatch RUN_COMMAND with PendingIntent so stdout/stderr/exit
 *     come back to us — used for "Run in Termux" buttons in the
 *     editor and the cloud-build fallback.
 *
 * No-ops on iOS — iOS has no Termux equivalent.
 */
export interface CodexTermuxNative {
  isInstalled(): Promise<boolean>;
  open(): Promise<'opened' | 'install_redirect'>;
  runCommand(
    command: string,
    args: readonly string[],
    background: boolean,
  ): Promise<{status: 'dispatched'}>;
  runCommandAndCapture(
    command: string,
    args: readonly string[],
    workdir: string | null,
  ): Promise<{runId: number; status: 'dispatched'}>;
}

export interface TermuxResult {
  runId: number;
  stdout: string;
  stderr: string;
  exitCode: number;
  errorMessage?: string;
}

function getModule(): CodexTermuxNative | null {
  if (Platform.OS !== 'android') {return null;}
  const mod = (NativeModules ?? {}).CodexTermuxNative as
    | CodexTermuxNative
    | undefined;
  return mod ?? null;
}

export async function isTermuxInstalled(): Promise<boolean> {
  const mod = getModule();
  if (!mod) {return false;}
  return mod.isInstalled();
}

export async function openTermux(): Promise<'opened' | 'install_redirect' | 'unsupported'> {
  const mod = getModule();
  if (!mod) {return 'unsupported';}
  return mod.open();
}

export async function runInTermux(
  command: string,
  args: readonly string[] = [],
  options: {background?: boolean} = {},
): Promise<void> {
  const mod = getModule();
  if (!mod) {
    throw new Error('termux_unsupported: Termux integration is Android-only');
  }
  await mod.runCommand(command, args, options.background ?? false);
}

/**
 * Run a command in Termux headless and resolve with its output. The
 * native side fires RUN_COMMAND with a PendingIntent; Termux pushes
 * stdout/stderr/exitCode back; we resolve when the matching event
 * arrives. The 5-minute cap matches the user-visible cloud build
 * timeout — past that, something is genuinely wrong.
 */
export function runInTermuxCapturing(
  command: string,
  args: readonly string[] = [],
  options: {workdir?: string; timeoutMs?: number} = {},
): Promise<TermuxResult> {
  const mod = getModule();
  if (!mod) {
    return Promise.reject(
      new Error('termux_unsupported: Termux integration is Android-only'),
    );
  }
  const timeoutMs = options.timeoutMs ?? 5 * 60_000;
  return new Promise<TermuxResult>((resolve, reject) => {
    let runId: number | null = null;
    let unsubscribe: (() => void) | null = null;
    const timer = setTimeout(() => {
      unsubscribe?.();
      reject(new Error('termux_run_timeout'));
    }, timeoutMs);
    mod
      .runCommandAndCapture(command, args, options.workdir ?? null)
      .then(({runId: id}) => {
        runId = id;
        const sub = DeviceEventEmitter.addListener(
          'codex.termuxResult',
          (raw: TermuxResult) => {
            if (raw.runId !== runId) return;
            clearTimeout(timer);
            sub.remove();
            resolve(raw);
          },
        );
        unsubscribe = () => sub.remove();
      })
      .catch(err => {
        clearTimeout(timer);
        reject(err);
      });
  });
}
