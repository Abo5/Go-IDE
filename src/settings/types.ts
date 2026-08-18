import {z} from 'zod';

/** Accent color tokens. Themes apply these as `primaryAccent`. */
export const ACCENT_COLORS = ['blue', 'purple', 'green', 'orange', 'pink'] as const;
export type AccentColor = (typeof ACCENT_COLORS)[number];

/** Editor monospace font family. RN ships Menlo on iOS by default; users can pick Courier or system mono. */
export const EDITOR_FONTS = ['Menlo', 'Courier New', 'system-mono'] as const;
export type EditorFont = (typeof EDITOR_FONTS)[number];

export const AppSettingsSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    theme: z.enum(['light', 'dark']).default('dark'),
    locale: z.enum(['en', 'ar']).default('en'),
    /** Telemetry opt-in. Defaults to false (privacy-first). */
    telemetry: z.boolean().default(false),
    /** True after the user has seen the onboarding flow. */
    onboarded: z.boolean().default(false),
    /** Accent color override; null/missing = theme default. */
    accentColor: z.enum(ACCENT_COLORS).default('blue'),
    /** Editor monospace font family. */
    editorFont: z.enum(EDITOR_FONTS).default('Menlo'),
    /** Cloud base URLs. Empty = "use local services / disabled". */
    cloudModuleResolverURL: z.string().default(''),
    cloudBuildURL: z.string().default(''),
    cloudLSPURL: z.string().default(''),
  })
  .strict();

export type AppSettings = z.infer<typeof AppSettingsSchema>;

export const DEFAULT_SETTINGS: AppSettings = AppSettingsSchema.parse({});

/** Hex color for each accent. Tied to the iOS HIG palette. */
export const ACCENT_HEX: Record<AccentColor, string> = {
  blue: '#007ACC', // VS Code signature blue (statusBar / focused / link)
  purple: '#BF5AF2',
  green: '#30D158',
  orange: '#FF9F0A',
  pink: '#FF375F',
};
