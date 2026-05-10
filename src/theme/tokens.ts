/**
 * Theme tokens. Names follow Apple HIG semantics so screens read like
 * intent ("primaryAccent") rather than implementation ("blue500").
 *
 * Migration policy: new screens use these tokens via `useTheme()`. Existing
 * screens may use hard-coded colors temporarily and migrate one PR at a
 * time — track the list in `MASTER_PLAN.md` §12.
 */

export type ThemeName = 'light' | 'dark';

export interface ThemeColors {
  /** Background of the root scroll surface. */
  background: string;
  /** Background of a row/card. */
  surface: string;
  /** Background under a screen header / toolbar. */
  surfaceMuted: string;
  /** Hairline divider. */
  divider: string;

  /** Primary text. */
  text: string;
  /** Secondary / metadata text. */
  textMuted: string;
  /** Disabled / placeholder text. */
  textDisabled: string;

  /** Brand accent (primary buttons, links). */
  primaryAccent: string;
  /** Text color on top of `primaryAccent`. */
  onPrimaryAccent: string;
  /** Destructive action (delete). */
  destructive: string;
  /** Success indicator. */
  success: string;
  /** Warning indicator. */
  warning: string;
}

export interface ThemeSpacing {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
}

export interface ThemeRadius {
  sm: number;
  md: number;
  lg: number;
  pill: number;
}

export interface ThemeTypography {
  title: number;
  heading: number;
  body: number;
  caption: number;
  monoSmall: number;
}

export interface Theme {
  name: ThemeName;
  colors: ThemeColors;
  spacing: ThemeSpacing;
  radius: ThemeRadius;
  type: ThemeTypography;
}

const SPACING: ThemeSpacing = {xs: 4, sm: 8, md: 12, lg: 16, xl: 24};
// Square corners across the board. Per ADR-0007 (WIRED design) the
// only round thing on the page is the system keyboard. The keys here
// are kept (sm/md/lg/pill) because dozens of screens reference them;
// they just all resolve to 0 now. New components that genuinely need
// a radius value should hard-code it locally.
const RADIUS: ThemeRadius = {sm: 0, md: 0, lg: 0, pill: 0};
const TYPE: ThemeTypography = {
  title: 28,
  heading: 18,
  body: 15,
  caption: 12,
  monoSmall: 13,
};

// Tokens follow VS Code's bundled "Light+" / "Dark+" themes, per
// user request to make the app feel like VS Code rather than a
// printed magazine. The colour names stay in their original
// Apple-HIG-inspired slots so existing screens don't need to touch
// their style objects.
export const lightTheme: Theme = {
  name: 'light',
  colors: {
    background: '#FFFFFF', // editor.background (Light+)
    surface: '#F3F3F3', // sideBar.background
    surfaceMuted: '#ECECEC', // editorWidget.background
    divider: '#E5E5E5', // panel.border
    text: '#333333', // editor.foreground
    textMuted: '#616161', // descriptionForeground
    textDisabled: '#BBBBBB',
    primaryAccent: '#007ACC', // VS Code's signature blue
    onPrimaryAccent: '#FFFFFF',
    destructive: '#A1260D', // errorForeground (Light+)
    success: '#388A34',
    warning: '#BF8803',
  },
  spacing: SPACING,
  radius: RADIUS,
  type: TYPE,
};

export const darkTheme: Theme = {
  name: 'dark',
  colors: {
    background: '#1E1E1E', // editor.background (Dark+)
    surface: '#252526', // sideBar.background
    surfaceMuted: '#2D2D30', // tab.inactiveBackground / activityBar
    divider: '#3E3E42', // panel.border
    text: '#CCCCCC', // editor.foreground (chrome)
    textMuted: '#969696', // descriptionForeground
    textDisabled: '#5A5A5A',
    primaryAccent: '#007ACC',
    onPrimaryAccent: '#FFFFFF',
    destructive: '#F48771',
    success: '#89D185',
    warning: '#CCA700',
  },
  spacing: SPACING,
  radius: RADIUS,
  type: TYPE,
};

export const THEMES: Record<ThemeName, Theme> = {
  light: lightTheme,
  dark: darkTheme,
};
