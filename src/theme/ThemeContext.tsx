import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import {Theme, ThemeName, THEMES, lightTheme} from './tokens';
import {wiredDark, wiredLight, WiredColors} from './wired';

interface ThemeContextValue {
  theme: Theme;
  themeName: ThemeName;
  setTheme: (name: ThemeName) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  children: ReactNode;
  initial?: ThemeName;
  onChange?: (name: ThemeName) => void;
  /** Optional override for the primary accent color (hex string). When
   * supplied, the theme's `primaryAccent` is replaced — useful for the
   * Settings screen's accent picker. */
  accentColor?: string | null;
}

export function ThemeProvider({
  children,
  initial = 'light',
  onChange,
  accentColor,
}: ThemeProviderProps): React.JSX.Element {
  const [themeName, setThemeName] = useState<ThemeName>(initial);

  const setTheme = useCallback(
    (name: ThemeName) => {
      setThemeName(name);
      onChange?.(name);
    },
    [onChange],
  );

  const toggleTheme = useCallback(
    () => setTheme(themeName === 'light' ? 'dark' : 'light'),
    [themeName, setTheme],
  );

  const value = useMemo<ThemeContextValue>(() => {
    const base = THEMES[themeName] ?? lightTheme;
    const theme: Theme = accentColor
      ? {
          ...base,
          colors: {...base.colors, primaryAccent: accentColor},
        }
      : base;
    return {theme, themeName, setTheme, toggleTheme};
  }, [themeName, accentColor, setTheme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside <ThemeProvider>');
  }
  return ctx.theme;
}

/**
 * Returns the WIRED-broadsheet colour token set for the active theme.
 * The "wired" tokens live alongside the legacy `Theme` for now; new
 * components should use this hook, the old screens still read from
 * `useTheme().colors`. We'll consolidate once the redesign is complete.
 */
export function useThemeColors(): WiredColors {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useThemeColors must be used inside <ThemeProvider>');
  }
  return ctx.themeName === 'dark' ? wiredDark : wiredLight;
}

export function useThemeControls(): {
  themeName: ThemeName;
  setTheme: (n: ThemeName) => void;
  toggleTheme: () => void;
} {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useThemeControls must be used inside <ThemeProvider>');
  }
  return {
    themeName: ctx.themeName,
    setTheme: ctx.setTheme,
    toggleTheme: ctx.toggleTheme,
  };
}
