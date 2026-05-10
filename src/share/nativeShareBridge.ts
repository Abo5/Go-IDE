import {DeviceEventEmitter, EmitterSubscription, Linking} from 'react-native';
import {FilePointer, FilePointerSchema} from '../core/types';
import {InMemorySharedFileResolver} from './InMemorySharedFileResolver';
import {makeShareLink} from './deepLink';

/**
 * Native event name emitted by `IncomingShareRouter.kt`. Keep in sync.
 */
export const NATIVE_SHARE_EVENT = 'codex.shareReceived';

interface NativeSharePayload {
  token: string;
  files: ReadonlyArray<FilePointer>;
}

function safeParse(raw: string): NativeSharePayload | null {
  try {
    const parsed = JSON.parse(raw) as {token?: string; files?: unknown[]};
    if (typeof parsed.token !== 'string' || !Array.isArray(parsed.files)) {
      return null;
    }
    const files: FilePointer[] = [];
    for (const f of parsed.files) {
      const v = FilePointerSchema.safeParse(f);
      if (v.success) {files.push(v.data);}
    }
    if (files.length === 0) {return null;}
    return {token: parsed.token, files};
  } catch {
    return null;
  }
}

export interface BridgeOptions {
  /** Auto-open the deep link `codex://share?token=…` after staging. Defaults true. */
  autoOpenDeepLink?: boolean;
  /** For tests: override the deep-link opener (default = `Linking.openURL`). */
  openURL?: (url: string) => Promise<unknown>;
}

/**
 * Wires the native share router to a JS-side resolver. When the Kotlin
 * `IncomingShareRouter` emits a `codex.shareReceived` event, we put the
 * staged file pointers into the resolver under the supplied token, then
 * fire `Linking` so the app's deep-link router navigates to
 * ShareImportScreen.
 *
 * Returns an unsubscribe function. Idempotent: calling twice without
 * unsubscribing leaks a listener; cleanup is the caller's job.
 */
export function attachNativeShareBridge(
  resolver: InMemorySharedFileResolver,
  options: BridgeOptions = {},
): () => void {
  const opener = options.openURL ?? ((url: string) => Linking.openURL(url));
  const subscription: EmitterSubscription = DeviceEventEmitter.addListener(
    NATIVE_SHARE_EVENT,
    (raw: string) => {
      const payload = safeParse(typeof raw === 'string' ? raw : JSON.stringify(raw));
      if (!payload) {return;}
      resolver.put(payload.token, payload.files);
      if (options.autoOpenDeepLink !== false) {
        void opener(makeShareLink(payload.token));
      }
    },
  );
  return () => subscription.remove();
}

// Exposed for tests so we can drive the bridge without an actual native event.
export const __testing = {safeParse};
