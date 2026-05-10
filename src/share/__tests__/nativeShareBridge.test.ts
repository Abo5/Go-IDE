/**
 * Bridge listener tests. We mock `DeviceEventEmitter` so we can dispatch
 * events synchronously and verify the resolver + deep-link side effects.
 */
import {DeviceEventEmitter} from 'react-native';
import {InMemorySharedFileResolver} from '../InMemorySharedFileResolver';
import {
  attachNativeShareBridge,
  NATIVE_SHARE_EVENT,
  __testing,
} from '../nativeShareBridge';

describe('safeParse', () => {
  it('returns null on bad JSON', () => {
    expect(__testing.safeParse('not json')).toBeNull();
  });

  it('returns null when token missing', () => {
    expect(
      __testing.safeParse(JSON.stringify({files: [validPointer()]})),
    ).toBeNull();
  });

  it('returns null when files array empty', () => {
    expect(
      __testing.safeParse(JSON.stringify({token: 't', files: []})),
    ).toBeNull();
  });

  it('drops malformed file pointers but keeps the rest', () => {
    const v = __testing.safeParse(
      JSON.stringify({
        token: 't',
        files: [validPointer(), {bad: 'pointer'}, validPointer({id: 'x2'})],
      }),
    );
    expect(v?.files).toHaveLength(2);
  });

  it('accepts a valid payload', () => {
    const v = __testing.safeParse(
      JSON.stringify({token: 't', files: [validPointer()]}),
    );
    expect(v).not.toBeNull();
    expect(v?.token).toBe('t');
    expect(v?.files).toHaveLength(1);
  });
});

describe('attachNativeShareBridge', () => {
  it('seeds the resolver and calls openURL on a valid event', () => {
    const resolver = new InMemorySharedFileResolver();
    const opens: string[] = [];
    const detach = attachNativeShareBridge(resolver, {
      openURL: async url => {
        opens.push(url);
      },
    });

    DeviceEventEmitter.emit(
      NATIVE_SHARE_EVENT,
      JSON.stringify({token: 'tok-A', files: [validPointer()]}),
    );

    return resolver.resolve('tok-A').then(t => {
      expect(t).not.toBeNull();
      expect(t?.files).toHaveLength(1);
      expect(opens).toEqual(['codex://share?token=tok-A']);
      detach();
    });
  });

  it('skips deep-link when autoOpenDeepLink: false', () => {
    const resolver = new InMemorySharedFileResolver();
    const opens: string[] = [];
    const detach = attachNativeShareBridge(resolver, {
      autoOpenDeepLink: false,
      openURL: async url => {
        opens.push(url);
      },
    });
    DeviceEventEmitter.emit(
      NATIVE_SHARE_EVENT,
      JSON.stringify({token: 'tok-B', files: [validPointer()]}),
    );
    expect(opens).toEqual([]);
    detach();
  });

  it('ignores malformed events', () => {
    const resolver = new InMemorySharedFileResolver();
    const detach = attachNativeShareBridge(resolver);
    DeviceEventEmitter.emit(NATIVE_SHARE_EVENT, 'gibberish');
    return resolver.resolve('anything').then(t => {
      expect(t).toBeNull();
      detach();
    });
  });

  it('detach() removes the listener', () => {
    const resolver = new InMemorySharedFileResolver();
    const opens: string[] = [];
    const detach = attachNativeShareBridge(resolver, {
      openURL: async url => {
        opens.push(url);
      },
    });
    detach();
    DeviceEventEmitter.emit(
      NATIVE_SHARE_EVENT,
      JSON.stringify({token: 'tok-C', files: [validPointer()]}),
    );
    return resolver.resolve('tok-C').then(t => {
      expect(t).toBeNull();
      expect(opens).toEqual([]);
    });
  });
});

function validPointer(over?: Partial<{id: string}>): unknown {
  return {
    id: over?.id ?? 'fp_test',
    path: '/data/cache/share-staging/x',
    mime: 'image/jpeg',
    sizeBytes: 12345,
    displayName: 'photo.jpg',
    stagedAt: 1_700_000_000_000,
  };
}
