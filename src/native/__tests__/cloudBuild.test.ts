/**
 * Tests for the JS-side cloud-build bridge wrapper. We mock the native
 * module + DeviceEventEmitter so the same code path runs as on a real
 * Android device, just without WorkManager underneath.
 */
import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';
import {
  cancelNativeCloudBuild,
  enqueueNativeCloudBuild,
  runNativeCloudBuild,
  subscribeNativeCloudBuild,
} from '../cloudBuild';

const originalOS = Platform.OS;

afterEach(() => {
  Object.defineProperty(Platform, 'OS', {value: originalOS, configurable: true});
  // Restore registered native modules — tests overwrite below.
  delete (NativeModules as Record<string, unknown>).CodexCloudBuildNative;
  jest.useRealTimers();
});

function setOS(os: 'ios' | 'android' | 'web'): void {
  Object.defineProperty(Platform, 'OS', {value: os, configurable: true});
}

interface FakeNativeCloudBuild {
  enqueueBuild: jest.Mock<Promise<string>, [unknown]>;
  cancelBuild: jest.Mock<Promise<void>, [string]>;
}

function installFake(): FakeNativeCloudBuild {
  const fake: FakeNativeCloudBuild = {
    enqueueBuild: jest.fn().mockResolvedValue('work-1'),
    cancelBuild: jest.fn().mockResolvedValue(undefined),
  };
  (NativeModules as Record<string, unknown>).CodexCloudBuildNative = fake;
  return fake;
}

describe('enqueueNativeCloudBuild', () => {
  it('throws on iOS because the bridge is Android-only', async () => {
    setOS('ios');
    installFake();
    await expect(
      enqueueNativeCloudBuild({
        baseUrl: 'https://x',
        workspaceId: 'w',
        snapshotKey: 's',
        command: 'build',
      }),
    ).rejects.toThrow(/native_cloud_build_unavailable/);
  });

  it('forwards args to the native module on Android', async () => {
    setOS('android');
    const fake = installFake();
    const id = await enqueueNativeCloudBuild({
      baseUrl: 'https://x',
      workspaceId: 'w',
      snapshotKey: 's',
      command: 'build',
      authToken: 'tok',
    });
    expect(id).toBe('work-1');
    expect(fake.enqueueBuild).toHaveBeenCalledWith({
      baseUrl: 'https://x',
      workspaceId: 'w',
      snapshotKey: 's',
      command: 'build',
      authToken: 'tok',
    });
  });
});

describe('subscribeNativeCloudBuild', () => {
  it('only fires for matching workId and stops after unsubscribe', () => {
    const seen: string[] = [];
    const off = subscribeNativeCloudBuild('work-1', ev => {
      seen.push(ev.state);
    });
    DeviceEventEmitter.emit('codex.cloudBuild', {workId: 'work-1', state: 'RUNNING'});
    DeviceEventEmitter.emit('codex.cloudBuild', {workId: 'other', state: 'RUNNING'});
    DeviceEventEmitter.emit('codex.cloudBuild', {workId: 'work-1', state: 'SUCCEEDED'});
    off();
    DeviceEventEmitter.emit('codex.cloudBuild', {workId: 'work-1', state: 'FAILED'});
    expect(seen).toEqual(['RUNNING', 'SUCCEEDED']);
  });
});

/**
 * Helper: yields once after the enqueue's promise has settled. Because
 * `runNativeCloudBuild` awaits the enqueue *before* attaching the
 * listener, we can simply spin the microtask queue a couple of times
 * after entering the call to guarantee the listener is wired before
 * we synthesize events.
 */
async function flushTicks(n = 5): Promise<void> {
  for (let i = 0; i < n; i++) {
    await Promise.resolve();
  }
}

describe('runNativeCloudBuild', () => {
  it('resolves with the SUCCEEDED event', async () => {
    setOS('android');
    installFake();
    const promise = runNativeCloudBuild({
      baseUrl: 'https://x',
      workspaceId: 'w',
      snapshotKey: 's',
      command: 'build',
    });
    await flushTicks();
    DeviceEventEmitter.emit('codex.cloudBuild', {workId: 'work-1', state: 'RUNNING'});
    DeviceEventEmitter.emit('codex.cloudBuild', {
      workId: 'work-1',
      state: 'SUCCEEDED',
      exitCode: 0,
      stdout: 'ok',
    });
    const ev = await promise;
    expect(ev.state).toBe('SUCCEEDED');
    expect(ev.exitCode).toBe(0);
    expect(ev.stdout).toBe('ok');
  });

  it('rejects on FAILED with the errorCode attached', async () => {
    setOS('android');
    installFake();
    const promise = runNativeCloudBuild({
      baseUrl: 'https://x',
      workspaceId: 'w',
      snapshotKey: 's',
      command: 'build',
    });
    await flushTicks();
    DeviceEventEmitter.emit('codex.cloudBuild', {
      workId: 'work-1',
      state: 'FAILED',
      errorCode: 'http_500',
      stderr: 'boom',
    });
    await expect(promise).rejects.toMatchObject({
      message: 'http_500',
      event: expect.objectContaining({stderr: 'boom'}),
    });
  });

  it('cancels and rejects on timeout', async () => {
    setOS('android');
    const fake = installFake();
    // Real timers here — we use a short real timeout (40 ms) instead
    // of fake timers because runNativeCloudBuild's `await` makes fake
    // timer + microtask interleaving brittle. 40 ms is well under the
    // jest 5s test cap and well above microtask noise.
    const promise = runNativeCloudBuild(
      {
        baseUrl: 'https://x',
        workspaceId: 'w',
        snapshotKey: 's',
        command: 'build',
      },
      {timeoutMs: 40},
    );
    await expect(promise).rejects.toThrow(/native_cloud_build_timeout/);
    expect(fake.cancelBuild).toHaveBeenCalledWith('work-1');
  });
});

describe('cancelNativeCloudBuild', () => {
  it('is a silent no-op on iOS', async () => {
    setOS('ios');
    const fake = installFake();
    await cancelNativeCloudBuild('work-1');
    expect(fake.cancelBuild).not.toHaveBeenCalled();
  });

  it('forwards to native on Android', async () => {
    setOS('android');
    const fake = installFake();
    await cancelNativeCloudBuild('work-1');
    expect(fake.cancelBuild).toHaveBeenCalledWith('work-1');
  });
});
