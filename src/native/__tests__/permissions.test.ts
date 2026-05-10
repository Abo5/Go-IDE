/**
 * Permission helper tests. We mock the underlying RN APIs so we can
 * drive every branch deterministically without an Android emulator.
 */
import {checkPermission, requestPermission} from '../permissions';
import {PermissionsAndroid, Platform} from 'react-native';

const originalOS = Platform.OS;
const originalVersion = Platform.Version;

afterEach(() => {
  Object.defineProperty(Platform, 'OS', {value: originalOS, configurable: true});
  Object.defineProperty(Platform, 'Version', {value: originalVersion, configurable: true});
  jest.restoreAllMocks();
});

function setPlatform(os: 'ios' | 'android', version: number = 34): void {
  Object.defineProperty(Platform, 'OS', {value: os, configurable: true});
  Object.defineProperty(Platform, 'Version', {value: version, configurable: true});
}

describe('checkPermission', () => {
  it('returns "unsupported" on iOS', async () => {
    setPlatform('ios');
    expect(await checkPermission('images')).toBe('unsupported');
    expect(await checkPermission('camera')).toBe('unsupported');
  });

  it('returns "granted" for images on Android < 33 (manifest-only)', async () => {
    setPlatform('android', 32);
    expect(await checkPermission('images')).toBe('granted');
  });

  it('asks PermissionsAndroid on Android 33+ for images', async () => {
    setPlatform('android', 34);
    const spy = jest
      .spyOn(PermissionsAndroid, 'check')
      .mockResolvedValue(true);
    expect(await checkPermission('images')).toBe('granted');
    expect(spy).toHaveBeenCalledWith('android.permission.READ_MEDIA_IMAGES');
  });

  it('returns "denied" when PermissionsAndroid.check is false', async () => {
    setPlatform('android', 34);
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    expect(await checkPermission('camera')).toBe('denied');
  });
});

describe('requestPermission', () => {
  it('returns "unsupported" on iOS', async () => {
    setPlatform('ios');
    expect(await requestPermission('images')).toBe('unsupported');
  });

  it('maps PermissionsAndroid.RESULTS.GRANTED → granted', async () => {
    setPlatform('android', 34);
    jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
    expect(await requestPermission('camera')).toBe('granted');
  });

  it('maps NEVER_ASK_AGAIN → never_ask_again', async () => {
    setPlatform('android', 34);
    jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
    expect(await requestPermission('camera')).toBe('never_ask_again');
  });

  it('maps DENIED → denied', async () => {
    setPlatform('android', 34);
    jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(PermissionsAndroid.RESULTS.DENIED);
    expect(await requestPermission('camera')).toBe('denied');
  });

  it('returns "granted" without prompting when image perm is not needed (Android < 33)', async () => {
    setPlatform('android', 32);
    const spy = jest.spyOn(PermissionsAndroid, 'request');
    expect(await requestPermission('images')).toBe('granted');
    expect(spy).not.toHaveBeenCalled();
  });
});
