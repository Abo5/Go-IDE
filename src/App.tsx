import React, {useEffect, useMemo, useState} from 'react';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {Provider} from 'react-redux';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {PaperProvider} from 'react-native-paper';
import {store} from './store';
import {RegistryProvider, useRegistry} from './core/react';
import {CloudHandlersWiring} from './core/CloudHandlersWiring';
import {WorkspaceProvider} from './workspace/react';
import {ThemeProvider} from './theme';
import {I18nProvider} from './i18n';
import {SharedFilesProvider, useDeepLinkRouter} from './share';
import {
  ACCENT_HEX,
  AppSettings,
  DEFAULT_SETTINGS,
  SettingsProvider,
  SettingsStore,
} from './settings';
import {CloudClientsProvider} from './cloud/CloudClientsContext';
import {KVStore, MemoryKVStore} from './workspace/persistence';
import {AsyncStorageKVStore} from './workspace/asyncStorageKV';
import ActionRunScreen from './screens/ActionRunScreen';
import ActivityScreen from './screens/ActivityScreen';
import WorkspaceScreen from './screens/WorkspaceScreen';
import ShareImportScreen from './screens/ShareImportScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import WorkflowsScreen from './screens/WorkflowsScreen';
import TerminalScreen from './screens/TerminalScreen';
import {ErrorBoundary} from './components/ErrorBoundary';
import {WidgetSyncBridge} from './native/WidgetSyncBridge';
import {BottomTabs} from './navigation/BottomTabs';

/**
 * Root navigation. The five most-used surfaces — Projects, Editor,
 * Terminal, Actions, Settings — live inside a `BottomTabs` shell so
 * Terminal is always one tap away (the prior stack-only setup hid it
 * three taps deep). Less frequent screens (Workspace file list, the
 * action runner, activity log, etc.) push on top of the tab shell.
 *
 * Note: Editor is reachable BOTH as a tab (empty-state when no file
 * is selected) AND as a navigate target with params from the workspace
 * file list. RN nav merges the params onto the tab — same screen
 * instance, no duplicate route.
 */
export type RootStackParamList = {
  Onboarding: undefined;
  Main: undefined;
  Workspace: undefined;
  Editor: {workspaceID: string; filePath: string};
  ActionRun: {actionID: string};
  Activity: undefined;
  ShareImport: {token: string};
  Workflows: undefined;
  /** Stack-pushed Terminal — separate from the Terminal tab. Used by
   * the Editor toolbar so that pressing Back returns to the file the
   * user was editing. The Terminal tab stays a top-level tab; this
   * route reuses the same screen. */
  TerminalDetail: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

function DeepLinkBridge(): React.JSX.Element | null {
  useDeepLinkRouter();
  return null;
}

function App(): React.JSX.Element {
  // Try AsyncStorage first; fall back to MemoryKVStore (jest, web, or
  // anywhere the package isn't linked). The fallback means dev still works,
  // it just doesn't persist between launches.
  const [kv, setKV] = useState<KVStore | null>(null);
  const [settingsStore, setSettingsStore] = useState<SettingsStore | null>(null);
  const [hydrated, setHydrated] = useState<AppSettings | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const real = await AsyncStorageKVStore.fromModule();
      const chosen: KVStore = real ?? new MemoryKVStore();
      if (cancelled) {return;}
      const ss = new SettingsStore(chosen);
      const loaded = await ss.load().catch(() => DEFAULT_SETTINGS);
      if (cancelled) {return;}
      setKV(chosen);
      setSettingsStore(ss);
      setHydrated(loaded);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!hydrated || !settingsStore) {
    return <Provider store={store}>{null as unknown as React.JSX.Element}</Provider>;
  }
  // kv is referenced indirectly via settingsStore; expose it for future
  // workspace persistence wiring (currently workspaces use their own
  // in-memory store). Mark as used to satisfy strict TS.
  void kv;

  return (
    <HydratedApp settingsStore={settingsStore} initial={hydrated} />
  );
}

function HydratedApp({
  settingsStore,
  initial,
}: {
  settingsStore: SettingsStore;
  initial: AppSettings;
}): React.JSX.Element {
  const [settings, setSettings] = useState<AppSettings>(initial);

  // Cloud config is derived from settings — single source of truth.
  const cloudConfig = useMemo(
    () => ({
      moduleResolverURL: settings.cloudModuleResolverURL,
      buildURL: settings.cloudBuildURL,
      lspURL: settings.cloudLSPURL,
    }),
    [settings.cloudModuleResolverURL, settings.cloudBuildURL, settings.cloudLSPURL],
  );

  // settingsStore.update is async; hydration above already wrote `initial`,
  // and Theme/I18n write through onChange handlers.
  const onThemeChange = (name: 'light' | 'dark') => {
    settingsStore.update({theme: name}).then(s => setSettings(s)).catch(() => {});
  };
  const onLocaleChange = (locale: 'en' | 'ar') => {
    settingsStore.update({locale}).then(s => setSettings(s)).catch(() => {});
  };

  return (
    <ErrorBoundary>
    <Provider store={store}>
      <SafeAreaProvider>
        <PaperProvider>
          <ThemeProvider
            initial={settings.theme}
            onChange={onThemeChange}
            accentColor={ACCENT_HEX[settings.accentColor]}>
            <I18nProvider initial={settings.locale} onChange={onLocaleChange}>
              <SettingsProvider store={settingsStore} initial={settings}>
                <CloudClientsProvider config={cloudConfig}>
                  <RegistryProvider>
                    <WorkspaceProvider>
                      <SharedFilesProvider>
                        <CloudHandlersWiring />
                        <WidgetSyncBridge />
                        <NavigationContainer>
                          <DeepLinkBridge />
                          <Stack.Navigator
                            initialRouteName={settings.onboarded ? 'Main' : 'Onboarding'}>
                            <Stack.Screen
                              name="Onboarding"
                              component={OnboardingScreen}
                              options={{headerShown: false}}
                            />
                            <Stack.Screen
                              name="Main"
                              component={BottomTabs}
                              options={{headerShown: false}}
                            />
                            <Stack.Screen name="Workspace" component={WorkspaceScreen} options={{title: 'Files'}} />
                            <Stack.Screen name="ActionRun" component={ActionRunScreen} options={{title: 'Run Action'}} />
                            <Stack.Screen name="Activity" component={ActivityScreen} options={{title: 'Activity'}} />
                            <Stack.Screen name="ShareImport" component={ShareImportScreen} options={{title: 'Import'}} />
                            <Stack.Screen name="Workflows" component={WorkflowsScreen} options={{title: 'Workflows'}} />
                            <Stack.Screen
                              name="TerminalDetail"
                              component={TerminalScreen}
                              options={{title: 'Terminal'}}
                            />
                          </Stack.Navigator>
                        </NavigationContainer>
                      </SharedFilesProvider>
                    </WorkspaceProvider>
                  </RegistryProvider>
                </CloudClientsProvider>
              </SettingsProvider>
            </I18nProvider>
          </ThemeProvider>
        </PaperProvider>
      </SafeAreaProvider>
    </Provider>
    </ErrorBoundary>
  );
}

// Re-export so other files can `import {useRegistry} from '../App'` if needed.
export {useRegistry};

export default App;
