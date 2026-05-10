# ADR-0007 — WIRED-broadsheet design language

**Status:** Accepted (2026-05-10)
**Supersedes:** the original "friendly App Store" Material-ish styling.

## Context

The first user shipped the app to a real device and immediately bounced
off two things:

1. **The Terminal screen had no entry point.** It existed at
   `Stack.Screen name="Terminal"` but the only navigations to it were
   from internal hooks; no user-visible button existed on Home, Editor,
   or anywhere else. The user literally asked "where is the terminal,
   why is the button missing when editing code?"
2. **The visual language did not feel like a developer tool.** It used
   rounded blue/grey buttons, drop shadows on cards, friendly emoji
   icons — the surface signalled "consumer utility app", not "code
   editor". Their feedback: "make it simpler and clearer for
   developers".

I cloned the reference repo `Danchuong/100caigiaodien` (a collection of
~100 home-page design briefs in WordPress), surveyed the three
delivered designs (`des-1` search portal, `des-2` magazine, `des-5`
WIRED broadsheet), and picked **des-5 (WIRED)** because its source
description maps almost word-for-word onto a developer-tool aesthetic:

> "terminal-like labels, hard-edged panels, compact text actions,
> grayscale + small blue accent."

## Decision

Adopt the WIRED-broadsheet design language for Codex. The full token
set lives in `src/theme/wired.ts` (`wiredLight`, `wiredDark`,
`wiredType`, `wiredSpace`, `wiredBorder`). The rules:

1. **Square corners.** Border-radius is 0 across the chrome. The only
   round thing on the page is the system keyboard.
2. **One accent.** `#057DBC` (light) / `#3FA6E0` (dark). Reserved for
   links, focused state, and the most important CTA on a screen.
   Don't introduce a second hue.
3. **Mono is uppercase.** Every monospace label gets
   `text-transform: uppercase` and 0.9–1.2px letter-spacing — no
   exceptions. The pattern is encapsulated in the `Kicker` component.
4. **No shadows, no gradients.** Hierarchy comes from typographic
   weight and 1px hairline rules, never depth tricks.
5. **Two button shapes.** `HardButton` (2px solid border, square,
   ALL-CAPS sans label) is the only button primitive; everything else
   composes it. The Terminal `↵ RUN` send key is the same primitive
   in the dark canvas variant.

Components in `src/components/wired/`:

- `Kicker` — mono ALL-CAPS eyebrow with optional 2-px section ribbon
  above. Used for every "GO IDE · SMART FILE ACTIONS" / "RECENT · 7" /
  "MODIFIED · 2 SYM · 0 ERR" label across the app.
- `HardButton` — primary action primitive. `variant: "outline"`
  (default) or `"filled"`; `tone: "ink" | "accent" | "danger"`.
- `Hairline` — 1px rule between sections, with an `inverse` flag for
  dark canvases (Terminal).

## Navigation: bottom tabs

The same redesign added a **persistent bottom tab navigator**
(`@react-navigation/bottom-tabs`) so Terminal is one tap away from
every screen. Five fixed tabs — `Projects · Editor · Terminal ·
Actions · Settings` — replace the prior stack-only setup. Tabs are
implemented in `src/navigation/BottomTabs.tsx`. The active tab gets a
2-px black ribbon under its label (the same section-ribbon move from
the print original).

Stack-pushed screens (Workspace file list, ActionRun, Activity,
Workflows, ShareImport) sit on top of the tab shell; the tab bar
hides while they're presented and the system back-gesture pops back
into the tabs.

## Renames

User-facing copy was rewritten for developer mental models:

| Was                  | Now (UI)             | Internal API (unchanged) |
|----------------------|----------------------|---------------------------|
| Workspaces           | Projects             | WorkspaceStore            |
| + New Workspace      | + NEW PROJECT        | createWorkspace           |
| Workflows            | Pipelines            | WorkflowEngine            |
| (no terminal button) | TERMINAL tab + `$_`  | TerminalSession           |
| chevron `›`          | arrow `→`            | —                         |
| friendly date string | `12 MIN AGO` mono    | —                         |
| category colour bar  | hairline `[PDF]` tag | —                         |

The internal symbols (`Workspace`, `WorkflowEngine`) keep the historical
names because changing them would ripple through tests, native modules,
and persisted JSON manifests for no real win.

## Consequences

- All five tab screens (Projects, Editor, Terminal, Actions, Settings)
  + the WorkspaceScreen modal use WIRED tokens. The four
  stack-pushed screens (ActionRun is partially migrated; Activity,
  Workflows, ShareImport are not yet touched) are next.
- The dark theme works out of the box because tokens come in
  `wiredLight` / `wiredDark` pairs.
- The `theme/tokens.ts` legacy theme still exists; new components read
  from `useThemeColors()` (WIRED tokens) and old screens read from
  `useTheme().colors`. Once every screen is migrated we'll delete the
  legacy file.
- The Editor toolbar gained a `$_` button as a redundancy — even with
  the bottom tab, the in-toolbar shortcut keeps the muscle memory
  short for users who treat editor + terminal as one workflow.
