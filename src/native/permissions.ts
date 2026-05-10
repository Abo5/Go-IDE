import {useCallback, useEffect, useState} from 'react';
import {PermissionsAndroid, Platform} from 'react-native';

/**
 * Logical permissions Codex asks for. Map to the right OS string per
 * platform inside the helper so callers don't need to think about it.
 */
export type AppPermission = 'images' | 'camera';

export type PermissionState =
  | 'granted'
  | 'denied'
  | 'never_ask_again'
  | 'unsupported'  // platform doesn't have this concept (web, iOS pre-13, etc.)
  | 'unknown';

/**
 * Returns the Android permission constant for an `AppPermission`, or
 * `null` when the platform / API level doesn't require a runtime grant.
 *
 * Computed lazily (per call) so unit tests can change `Platform.Version`
 * between cases without resetting modules.
 */
function androidPermissionFor(p: AppPermission): string | null {
  if (Platform.OS !== 'android') {return null;}
  switch (p) {
    case 'images':
      // Android 13 (API 33) introduced media-grouped permissions.
      // Older versions get coverage via manifest READ_EXTERNAL_STORAGE
      // with `android:maxSdkVersion=32`, so no runtime grant needed.
      return Platform.Version >= 33 ? 'android.permission.READ_MEDIA_IMAGES' : null;
    case 'camera':
      return 'android.permission.CAMERA';
  }
}

/**
 * Checks current permission status without prompting. Returns
 * `'unsupported'` on iOS / web because the Android-only API doesn't
 * apply — iOS uses Info.plist + UNUserNotificationCenter / Photos APIs.
 */
export async function checkPermission(p: AppPermission): Promise<PermissionState> {
  if (Platform.OS !== 'android') {return 'unsupported';}
  const native = androidPermissionFor(p);
  if (!native) {return 'granted';} // not needed on this OS version
  const ok = await PermissionsAndroid.check(
    native as Parameters<typeof PermissionsAndroid.check>[0],
  );
  return ok ? 'granted' : 'denied';
}

/** Requests the permission, showing the system dialog if needed. */
export async function requestPermission(p: AppPermission): Promise<PermissionState> {
  if (Platform.OS !== 'android') {return 'unsupported';}
  const native = androidPermissionFor(p);
  if (!native) {return 'granted';}
  const result = await PermissionsAndroid.request(
    native as Parameters<typeof PermissionsAndroid.request>[0],
  );
  switch (result) {
    case PermissionsAndroid.RESULTS.GRANTED:
      return 'granted';
    case PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN:
      return 'never_ask_again';
    default:
      return 'denied';
  }
}

/**
 * React hook around the two functions above. Calling `request()`
 * triggers the system dialog and updates state when the user answers.
 */
export function usePermission(p: AppPermission): {
  state: PermissionState;
  request: () => Promise<PermissionState>;
  refresh: () => void;
} {
  const [state, setState] = useState<PermissionState>('unknown');

  const refresh = useCallback(() => {
    void checkPermission(p).then(setState);
  }, [p]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const request = useCallback(async () => {
    const next = await requestPermission(p);
    setState(next);
    return next;
  }, [p]);

  return {state, request, refresh};
}
