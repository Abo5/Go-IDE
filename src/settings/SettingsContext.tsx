import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import {AppSettings, DEFAULT_SETTINGS} from './types';
import {SettingsStore} from './store';

interface SettingsContextValue {
  settings: AppSettings;
  update: (partial: Partial<AppSettings>) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export interface SettingsProviderProps {
  children: ReactNode;
  store: SettingsStore;
  initial: AppSettings;
}

export function SettingsProvider({
  children,
  store,
  initial,
}: SettingsProviderProps): React.JSX.Element {
  const [settings, setSettings] = useState<AppSettings>(initial);

  const update = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next = await store.update(partial);
      setSettings(next);
    },
    [store],
  );

  const value = useMemo(() => ({settings, update}), [settings, update]);
  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
}

export function useSettings(): AppSettings {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    return DEFAULT_SETTINGS;
  }
  return ctx.settings;
}

export function useSettingsControls(): {
  settings: AppSettings;
  update: (partial: Partial<AppSettings>) => Promise<void>;
} {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error(
      'useSettingsControls must be used inside <SettingsProvider>',
    );
  }
  return ctx;
}
