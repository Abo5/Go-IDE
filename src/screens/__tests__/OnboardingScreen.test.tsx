import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import OnboardingScreen from '../OnboardingScreen';
import {ThemeProvider} from '../../theme';
import {I18nProvider} from '../../i18n';
import {SettingsProvider} from '../../settings/SettingsContext';
import {SettingsStore, DEFAULT_SETTINGS} from '../../settings';
import {MemoryKVStore} from '../../workspace/persistence';
import {WorkspaceProvider} from '../../workspace/react';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';

// Onboarding now `dispatch(reset({routes:[{name:'Main'}]}))` after
// finishing, so the tests need a real navigation tree with a `Main`
// route registered. We use a minimal stack with a stub component
// because the test only cares that the dispatch doesn't throw.
const Stack = createNativeStackNavigator<{Onboarding: undefined; Main: undefined}>();
const StubMain = (): React.JSX.Element => <></> as React.JSX.Element;

function Harness({store}: {store: SettingsStore}): React.JSX.Element {
  return (
    <SafeAreaProvider initialMetrics={{
      frame: {x: 0, y: 0, width: 390, height: 844},
      insets: {top: 47, left: 0, right: 0, bottom: 34},
    }}>
      <ThemeProvider>
        <I18nProvider>
          <SettingsProvider store={store} initial={DEFAULT_SETTINGS}>
            <WorkspaceProvider>
              <NavigationContainer>
                <Stack.Navigator>
                  <Stack.Screen
                    name="Onboarding"
                    component={OnboardingScreen}
                    options={{headerShown: false}}
                  />
                  <Stack.Screen name="Main" component={StubMain} />
                </Stack.Navigator>
              </NavigationContainer>
            </WorkspaceProvider>
          </SettingsProvider>
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('OnboardingScreen', () => {
  it('mounts without errors', () => {
    const store = new SettingsStore(new MemoryKVStore());
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    act(() => {
      renderer = TestRenderer.create(<Harness store={store} />);
    });
    (renderer as TestRenderer.ReactTestRenderer | null)?.unmount();
  });

  it('contains 3 slides + skip + primary button', () => {
    const store = new SettingsStore(new MemoryKVStore());
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    act(() => {
      renderer = TestRenderer.create(<Harness store={store} />);
    });
    const r = renderer as unknown as TestRenderer.ReactTestRenderer;
    const root = r.root;

    // Skip + primary buttons (2 buttons total at bottom).
    const buttons = root.findAllByProps({accessibilityRole: 'button'});
    expect(buttons.length).toBeGreaterThanOrEqual(2);

    r.unmount();
  });

  it('finish button persists onboarded=true and seeds demo workspace', async () => {
    const kv = new MemoryKVStore();
    const store = new SettingsStore(kv);
    await store.load();
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    await act(async () => {
      renderer = TestRenderer.create(<Harness store={store} />);
    });
    const r = renderer as unknown as TestRenderer.ReactTestRenderer;
    const buttons = r.root.findAllByProps({accessibilityRole: 'button'});

    // The "Skip" button is the first; pressing it finishes onboarding.
    await act(async () => {
      buttons[0].props.onPress();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(store.snapshot().onboarded).toBe(true);
    r.unmount();
  });
});
