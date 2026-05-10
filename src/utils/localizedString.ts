import {NativeModules, Platform} from 'react-native';
import {LocalizedString} from '../core/types/manifest';

/**
 * Resolves a LocalizedString to the device locale. Falls back to "en"
 * when the device locale is missing, then to the first available key.
 */
export function localized(s: LocalizedString | undefined, fallback = ''): string {
  if (!s) {return fallback;}
  const locale = currentLocale();
  const lang = locale.split(/[-_]/)[0];
  return s[locale] ?? s[lang] ?? s.en ?? Object.values(s)[0] ?? fallback;
}

function currentLocale(): string {
  try {
    if (Platform.OS === 'ios') {
      const settings =
        NativeModules.SettingsManager?.settings ?? {};
      const langs: string[] | undefined = settings.AppleLanguages;
      if (langs && langs.length > 0) {return langs[0];}
      return settings.AppleLocale ?? 'en';
    }
    if (Platform.OS === 'android') {
      return NativeModules.I18nManager?.localeIdentifier ?? 'en';
    }
  } catch {
    // best-effort; fall through
  }
  return 'en';
}
