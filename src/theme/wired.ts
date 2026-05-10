/**
 * VS Code Dark+ design tokens for Codex.
 *
 * Replaces the previous "WIRED broadsheet" palette per user feedback
 * ("ابي تصميم كانه vs code"). The exported names are kept (`wiredLight`,
 * `wiredDark`, `Kicker`, `HardButton`) so the rest of the app doesn't
 * have to change imports — only the *values* shifted. We will rename
 * the module in a follow-up.
 *
 * Reference: VS Code's bundled Dark+ theme + the editorial chrome
 * surrounding it (activity bar, side bar, status bar).
 *
 * Rules of the system:
 *   1. Dark first. The light theme exists but the canonical surface is
 *      `#1E1E1E` editor on a darker `#252526` chrome.
 *   2. One blue. `#007ACC` is the status-bar / focused-link / active-
 *      tab indicator. Don't add a second hue.
 *   3. Square corners. VS Code uses 0-radius for tabs, panels, the
 *      activity bar. We follow.
 *   4. Mono is fine in any case. The forced ALL-CAPS rule from WIRED
 *      is dropped — VS Code labels are sentence-case.
 *   5. Borders are 1-px `#3E3E42` separators. No 2-px section ribbons.
 */

export const wiredLight = {
  // VS Code's "Light+" theme surfaces. Kept for users who toggle.
  paper: '#FFFFFF',
  ink: '#333333',
  inkSoft: '#1E1E1E',
  accent: '#007ACC',
  caption: '#616161',
  disabled: '#BBBBBB',
  hairline: '#E5E5E5',
  panel: '#F3F3F3',
  // Editor canvas — slightly off-white per Light+.
  codeBg: '#FFFFFF',
  codeFg: '#000000',
  codeAccent: '#007ACC',
  danger: '#A1260D',
  ok: '#388A34',
};

export const wiredDark = {
  // Dark+ surfaces, Pixel-perfect from the upstream theme JSON.
  paper: '#1E1E1E', // editor background
  ink: '#CCCCCC', // primary text
  inkSoft: '#FFFFFF', // headings
  accent: '#007ACC', // status bar / focused / link
  caption: '#969696', // editorWidget.foreground
  disabled: '#5A5A5A',
  hairline: '#3E3E42', // panel.border
  panel: '#252526', // sideBar.background
  codeBg: '#1E1E1E',
  codeFg: '#D4D4D4', // editor.foreground
  codeAccent: '#569CD6', // keyword color
  danger: '#F48771', // errorForeground
  ok: '#89D185', // gitDecoration.modifiedResourceForeground (close enough)
};

export type WiredColors = typeof wiredLight;

/**
 * Type scale. VS Code uses 13 px as the base for editor + panels; we
 * follow that, with 11 px for status bar / chrome and 22 px for any
 * "display" headline (rare in VS Code, but useful for empty states).
 */
export const wiredType = {
  displayHero: {fontSize: 22, fontWeight: '600' as const, letterSpacing: 0},
  displayMid: {fontSize: 18, fontWeight: '600' as const, letterSpacing: 0},
  sectionHeading: {fontSize: 13, fontWeight: '700' as const, letterSpacing: 0},
  uiHeading: {fontSize: 13, fontWeight: '600' as const, letterSpacing: 0},
  body: {fontSize: 13, fontWeight: '400' as const},
  bodySmall: {fontSize: 12, fontWeight: '400' as const},
  buttonLabel: {fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.2},
  // Kicker is now sentence-case 11 px — used for status-bar segments.
  // Callers no longer force `textTransform: 'uppercase'` (the
  // `Kicker` component used to do this; it stopped after the redesign).
  kicker: {fontSize: 11, fontWeight: '600' as const, letterSpacing: 0},
  meta: {fontSize: 11, fontWeight: '400' as const, letterSpacing: 0},
  code: {fontSize: 13, fontWeight: '400' as const, letterSpacing: 0},
};

export const wiredSpace = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 40,
};

export const wiredBorder = {
  hairline: 1,
  hard: 1, // VS Code uses 1-px borders even for active states
};

export const wiredFont = {
  sans: undefined, // system default sans
  mono: 'monospace' as const,
};
