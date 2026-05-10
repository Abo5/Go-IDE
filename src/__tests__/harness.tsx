/**
 * Shared test harness. Wraps the full provider stack so screen tests can
 * mount any component without re-stating Providers. Tests pass:
 *   - `withSeedFile` to pre-create a workspace + file
 *   - `withSharedFileResolver` to seed share tokens
 *   - `cloudConfig` to override URLs (defaults to all empty)
 */
import React from 'react';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {Provider} from 'react-redux';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {PaperProvider} from 'react-native-paper';
import {store} from '../store';
import {RegistryProvider} from '../core/react';
import {
  WorkspaceProvider,
  useActiveWorkspaceID,
  useWorkspaceStore,
} from '../workspace/react';
import {ThemeProvider} from '../theme';
import {I18nProvider} from '../i18n';
import {SharedFilesProvider} from '../share';
import {InMemorySharedFileResolver} from '../share/InMemorySharedFileResolver';
import {CloudClientsProvider} from '../cloud/CloudClientsContext';
import {SettingsProvider} from '../settings/SettingsContext';
import {SettingsStore, DEFAULT_SETTINGS} from '../settings';
import {MemoryKVStore} from '../workspace/persistence';

export interface HarnessSeedFile {
  workspaceID: string;
  path: string;
  content: string;
}

export interface HarnessOptions {
  withSeedFile?: HarnessSeedFile;
  withSharedFileResolver?: InMemorySharedFileResolver;
  cloudConfig?: {moduleResolverURL: string; buildURL: string; lspURL: string};
}

interface HarnessProps extends HarnessOptions {
  children: React.ReactNode;
}

/**
 * Provider stack identical to App.tsx but with deterministic in-memory
 * stores. Use via `renderInHarness(<Component />)` for one-shot tests.
 */
export function Harness({
  children,
  withSeedFile,
  withSharedFileResolver,
  cloudConfig = {moduleResolverURL: '', buildURL: '', lspURL: ''},
}: HarnessProps): React.JSX.Element {
  const settingsStore = React.useMemo(
    () => new SettingsStore(new MemoryKVStore()),
    [],
  );
  const Seeder: React.FC = () => {
    const wsStore = useWorkspaceStore();
    const {setID} = useActiveWorkspaceID();
    React.useEffect(() => {
      if (!withSeedFile) {return;}
      (async () => {
        if (!wsStore.hasWorkspace(withSeedFile.workspaceID)) {
          await wsStore.createWorkspace({
            id: withSeedFile.workspaceID,
            name: 'Seed',
          });
          await wsStore.writeFile({
            workspaceID: withSeedFile.workspaceID,
            path: withSeedFile.path,
            content: withSeedFile.content,
          });
        }
        setID(withSeedFile.workspaceID);
      })();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return null;
  };
  return (
    <Provider store={store}>
      <SafeAreaProvider initialMetrics={{
        frame: {x: 0, y: 0, width: 390, height: 844},
        insets: {top: 47, left: 0, right: 0, bottom: 34},
      }}>
        <PaperProvider>
          <ThemeProvider>
            <I18nProvider>
              <SettingsProvider store={settingsStore} initial={DEFAULT_SETTINGS}>
                <CloudClientsProvider config={cloudConfig}>
                  <RegistryProvider>
                    <WorkspaceProvider>
                      <SharedFilesProvider resolver={withSharedFileResolver}>
                        <Seeder />
                        <NavigationContainer>{children}</NavigationContainer>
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
  );
}

const Stack = createNativeStackNavigator();

/**
 * Convenience: wrap a screen component in a single-route navigator inside
 * the harness. Returns a JSX element ready for `TestRenderer.create`.
 */
export function harnessForScreen(
  Component: React.ComponentType,
  initialParams?: object,
  options: HarnessOptions = {},
): React.JSX.Element {
  return (
    <Harness {...options}>
      <Stack.Navigator>
        <Stack.Screen
          name="Test"
          component={Component}
          initialParams={initialParams}
        />
      </Stack.Navigator>
    </Harness>
  );
}
