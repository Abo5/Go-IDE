import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import en from './locales/en.json';
import ar from './locales/ar.json';

export type Locale = 'en' | 'ar';

export const SUPPORTED_LOCALES: readonly Locale[] = ['en', 'ar'];

const RESOURCES: Record<Locale, Record<string, string>> = {
  en: en as Record<string, string>,
  ar: ar as Record<string, string>,
};

interface I18nContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string, fallback?: string) => string;
  isRTL: boolean;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export interface I18nProviderProps {
  children: ReactNode;
  initial?: Locale;
  onChange?: (locale: Locale) => void;
}

export function I18nProvider({
  children,
  initial = 'en',
  onChange,
}: I18nProviderProps): React.JSX.Element {
  const [locale, setLocaleState] = useState<Locale>(initial);

  const setLocale = useCallback(
    (l: Locale) => {
      setLocaleState(l);
      onChange?.(l);
    },
    [onChange],
  );

  const t = useCallback(
    (key: string, fallback?: string): string => {
      const table = RESOURCES[locale] ?? RESOURCES.en;
      return table[key] ?? RESOURCES.en[key] ?? fallback ?? key;
    },
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({locale, setLocale, t, isRTL: locale === 'ar'}),
    [locale, setLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT(): (key: string, fallback?: string) => string {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useT must be used inside <I18nProvider>');
  }
  return ctx.t;
}

export function useLocale(): {
  locale: Locale;
  setLocale: (l: Locale) => void;
  isRTL: boolean;
} {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useLocale must be used inside <I18nProvider>');
  }
  return {locale: ctx.locale, setLocale: ctx.setLocale, isRTL: ctx.isRTL};
}
