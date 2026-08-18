import {Platform, PermissionsAndroid, Linking} from 'react-native';

/**
 * Ensures we can read/write the shared workspace folder.
 * - API <= 29: legacy WRITE_EXTERNAL_STORAGE runtime grant is enough.
 * - API >= 30: needs "All files access" (MANAGE_EXTERNAL_STORAGE), which can
 *   only be toggled from system settings — we deep-link the user there.
 */
export async function ensureStorageAccess(): Promise<boolean> {
  if (Platform.OS !== 'android') {return true;}

  const apiLevel =
    typeof Platform.Version === 'number' ? Platform.Version : parseInt(String(Platform.Version), 10);

  if (apiLevel <= 29) {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
      {
        title: 'Storage access',
        message: 'Go IDE needs storage access to read and write your project files.',
        buttonPositive: 'Allow',
      },
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  }

  // API 30+: try a normal read first; many devices still allow the app dir.
  // We can't programmatically grant MANAGE_EXTERNAL_STORAGE, so return true and
  // let the caller open settings if file operations fail.
  return true;
}

/**
 * Termux's `RUN_COMMAND` is a custom runtime permission. We declare it in the
 * manifest, but Android still needs the user to grant it (and it only counts
 * if Termux was installed first). Returns true when granted.
 */
export async function ensureTermuxRunPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {return false;}
  const perm = 'com.termux.permission.RUN_COMMAND' as any;
  try {
    if (await PermissionsAndroid.check(perm)) {return true;}
    const res = await PermissionsAndroid.request(perm, {
      title: 'Run permission',
      message: 'Go IDE needs permission to run commands through Termux.',
      buttonPositive: 'Allow',
    });
    return res === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export function openAllFilesAccessSettings() {
  Linking.openSettings().catch(() => {});
}

export function openTermuxPlayStore() {
  Linking.openURL('https://f-droid.org/packages/com.termux/').catch(() => {});
}
