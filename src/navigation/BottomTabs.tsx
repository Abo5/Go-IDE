import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {useThemeColors} from '../theme';
import {wiredBorder, wiredFont, wiredSpace, wiredType} from '../theme/wired';
import HomeScreen from '../screens/HomeScreen';
import EditorScreen from '../screens/EditorScreen';
import TerminalScreen from '../screens/TerminalScreen';
import ActionsScreen from '../screens/ActionsScreen';
import SettingsScreen from '../screens/SettingsScreen';

/**
 * Bottom-tab navigator. Five fixed slots — Projects, Editor, Terminal,
 * Actions, Settings — visible from every screen. The "Terminal"
 * tab is the answer to the prior complaint that the Terminal screen
 * existed but was unreachable from anywhere except a deep-link.
 *
 * The bar follows the WIRED idiom:
 *   - paper-white background (or paper-dark in dark theme)
 *   - 1px hairline above
 *   - mono UPPERCASE labels with wide tracking
 *   - the active tab gets a 2px black ribbon underneath the label,
 *     borrowing the section-ribbon move from the print original.
 */
export type RootTabParamList = {
  Projects: undefined;
  Editor: {workspaceID?: string; filePath?: string} | undefined;
  Terminal: undefined;
  Actions: undefined;
  Settings: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

// Tabs are text-only — the user asked for the decorative glyphs to
// go. The active-tab ribbon under the label is the only adornment.
const TAB_GLYPHS: Record<keyof RootTabParamList, string> = {
  Projects: '',
  Editor: '',
  Terminal: '',
  Actions: '',
  Settings: '',
};

export function BottomTabs(): React.JSX.Element {
  const c = useThemeColors();
  return (
    <Tab.Navigator
      screenOptions={({navigation}) => ({
        headerShown: false,
        tabBarShowLabel: true,
        tabBarStyle: {
          backgroundColor: c.paper,
          borderTopColor: c.hairline,
          borderTopWidth: wiredBorder.hairline,
          height: 64,
          paddingTop: 6,
          paddingBottom: 6,
          elevation: 0,
        },
        tabBarItemStyle: {paddingVertical: 4},
        tabBarButton: () => null, // we render our own row below
        tabBarBackground: () => (
          <View style={{flex: 1, backgroundColor: c.paper}} />
        ),
      })}
      tabBar={({state, navigation}) => {
        return (
          <View
            style={[
              styles.bar,
              {
                backgroundColor: c.paper,
                borderTopColor: c.hairline,
              },
            ]}>
            {state.routes.map((route, index) => {
              const focused = state.index === index;
              const name = route.name as keyof RootTabParamList;
              return (
                <TouchableOpacity
                  key={route.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${name} tab`}
                  accessibilityState={focused ? {selected: true} : {}}
                  onPress={() => {
                    if (focused) return;
                    navigation.navigate(route.name as never);
                  }}
                  style={styles.tab}>
                  <Text
                    style={[
                      styles.label,
                      {color: focused ? c.accent : c.caption},
                    ]}>
                    {name}
                  </Text>
                  {focused && (
                    <View style={[styles.ribbon, {backgroundColor: c.accent}]} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        );
      }}>
      <Tab.Screen name="Projects" component={HomeScreen} />
      <Tab.Screen name="Editor" component={EditorScreen} />
      <Tab.Screen name="Terminal" component={TerminalScreen} />
      <Tab.Screen name="Actions" component={ActionsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    height: 64,
    borderTopWidth: wiredBorder.hairline,
    paddingTop: wiredSpace.sm,
    paddingBottom: wiredSpace.sm,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: {
    fontSize: 18,
    marginBottom: 2,
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
  },
  ribbon: {
    // Active-tab indicator — top edge, 2 px, accent blue (VS Code's
    // active-tab marker is a thin top border in `tab.activeBorderTop`).
    position: 'absolute',
    top: 0,
    height: 2,
    width: '60%',
  },
});
