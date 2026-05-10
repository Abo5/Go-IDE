import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';

/**
 * Bridge for the Android `CodexCloudBuildNative` module — wraps a
 * WorkManager-backed cloud build that runs in a foreground service.
 *
 * Why bother (vs. the plain TS `BuildClient`):
 *   - The TS client uses fetch(), which lives in the JS context. If the
 *     user backgrounds the app, Android starts killing things ~30 s
 *     later, and a 2-minute Go build dies mid-flight.
 *   - WorkManager + a foreground service can run for several minutes
 *     with a notification visible. Once the build finishes, output is
 *     delivered as a `codex.cloudBuild` event with state="SUCCEEDED".
 *
 * iOS path (post-MVP) will use `BGProcessingTaskRequest` + a
 * BackgroundTasks framework wrapper. Until then, iOS callers should
 * fall back to the in-process `BuildClient`.
 */

export interface NativeCloudBuildArgs {
  baseUrl: string;
  workspaceId: string;
  snapshotKey: string;
  command: 'build' | 'vet' | 'test';
  authToken?: string;
}

export type NativeCloudBuildState =
  | 'ENQUEUED'
  | 'RUNNING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'BLOCKED'
  | 'CANCELLED';

export interface NativeCloudBuildEvent {
  workId: string;
  state: NativeCloudBuildState;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
  errorCode?: string;
}

interface CodexCloudBuildNative {
  enqueueBuild(args: NativeCloudBuildArgs): Promise<string>;
  cancelBuild(workId: string): Promise<void>;
}

function getModule(): CodexCloudBuildNative | null {
  if (Platform.OS !== 'android') {return null;}
  const mod = (NativeModules ?? {}).CodexCloudBuildNative as
    | CodexCloudBuildNative
    | undefined;
  return mod ?? null;
}

/**
 * Enqueues a long-running cloud build. Returns the workId so callers
 * can correlate events. Throws if the bridge isn't available (caller
 * should fall back to the in-process client).
 */
export async function enqueueNativeCloudBuild(
  args: NativeCloudBuildArgs,
): Promise<string> {
  const mod = getModule();
  if (!mod) {
    throw new Error(
      'native_cloud_build_unavailable: WorkManager bridge is Android-only',
    );
  }
  return mod.enqueueBuild(args);
}

/** Cancels a build by id. No-op if the bridge isn't available. */
export async function cancelNativeCloudBuild(workId: string): Promise<void> {
  const mod = getModule();
  if (!mod) {return;}
  await mod.cancelBuild(workId);
}

/**
 * Subscribes to build events for a specific workId. Returns an
 * unsubscribe function. The listener fires multiple times (state
 * transitions + final result).
 */
export function subscribeNativeCloudBuild(
  workId: string,
  listener: (event: NativeCloudBuildEvent) => void,
): () => void {
  const sub = DeviceEventEmitter.addListener(
    'codex.cloudBuild',
    (raw: NativeCloudBuildEvent) => {
      if (raw && raw.workId === workId) {
        listener(raw);
      }
    },
  );
  return () => sub.remove();
}

/**
 * Convenience: enqueue + await terminal state in a single promise.
 * Resolves with the final event; rejects on FAILED / CANCELLED.
 *
 * The 10-minute hard cap matches the server-side build timeout — past
 * that, something is genuinely wrong and we'd rather surface an error
 * than hang.
 */
export async function runNativeCloudBuild(
  args: NativeCloudBuildArgs,
  options?: {timeoutMs?: number},
): Promise<NativeCloudBuildEvent> {
  const timeoutMs = options?.timeoutMs ?? 10 * 60_000;
  // Resolve enqueue first so workId exists before we set up listeners
  // and the timer. This makes test sequencing deterministic — callers
  // can `await runNativeCloudBuild(...)` and the next microtask is
  // guaranteed to have the listener wired up.
  const workId = await enqueueNativeCloudBuild(args);
  return new Promise<NativeCloudBuildEvent>((resolve, reject) => {
    let settled = false;
    const finish = (cb: () => void): void => {
      if (settled) {return;}
      settled = true;
      clearTimeout(timer);
      off();
      cb();
    };
    const off = subscribeNativeCloudBuild(workId, ev => {
      if (ev.state === 'SUCCEEDED') {
        finish(() => resolve(ev));
      } else if (ev.state === 'FAILED' || ev.state === 'CANCELLED') {
        finish(() =>
          reject(
            Object.assign(new Error(ev.errorCode ?? ev.state.toLowerCase()), {
              event: ev,
            }),
          ),
        );
      }
    });
    const timer = setTimeout(() => {
      finish(() => {
        void cancelNativeCloudBuild(workId);
        reject(new Error('native_cloud_build_timeout'));
      });
    }, timeoutMs);
  });
}
