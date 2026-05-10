import {NativeModules, Platform} from 'react-native';
import {
  CodexActionsNative,
  CodexFilesNative,
  CodexTerminalNative,
  CodexWidgetNative,
  NativeBridgeMissingError,
  NativeBridges,
} from './types';

/**
 * Resolves the native modules. Returns `null` for any module that's not
 * registered (so dev/test environments don't crash on import). Production
 * code that calls a method should `requireBridge(...)` to fail loudly.
 *
 * Looks for both iOS (`CodexTerminalNative`) and Android (same name —
 * Kotlin modules register under the same JS name, see the
 * `android/app/src/main/java/com/codex/{terminal,actions,files}/`
 * Codex*Module.kt files).
 */
export function getNativeBridges(): NativeBridges {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return {terminal: null, actions: null, files: null, widget: null};
  }
  const all = NativeModules ?? {};
  return {
    terminal: (all.CodexTerminalNative as CodexTerminalNative | undefined) ?? null,
    actions: (all.CodexActionsNative as CodexActionsNative | undefined) ?? null,
    files: (all.CodexFilesNative as CodexFilesNative | undefined) ?? null,
    // Widget bridge ships only on Android (iOS uses WidgetKit timelines
    // through a separate extension target — see ADR-0001).
    widget:
      Platform.OS === 'android'
        ? ((all.CodexWidgetNative as CodexWidgetNative | undefined) ?? null)
        : null,
  };
}

export function requireBridge<K extends keyof NativeBridges>(
  bridges: NativeBridges,
  key: K,
): NonNullable<NativeBridges[K]> {
  const bridge = bridges[key];
  if (!bridge) {
    throw new NativeBridgeMissingError(key);
  }
  return bridge as NonNullable<NativeBridges[K]>;
}

export * from './types';
export * from './permissions';
export * from './widgetSync';
export * from './cloudBuild';
export * from './termux';
export * from './embeddedShell';
