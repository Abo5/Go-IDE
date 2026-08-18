import React, {createContext, useContext, useEffect, useState} from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  createBottomTabNavigator,
  BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useThemeControls} from '../theme';
import HomeScreen from '../screens/HomeScreen';
import EditorScreen from '../screens/EditorScreen';
import TerminalScreen from '../screens/TerminalScreen';
import ActionsScreen from '../screens/ActionsScreen';
import SettingsScreen from '../screens/SettingsScreen';

/**
 * VS Code-style IDE shell.
 *
 * The five surfaces still live inside a `BottomTabs` navigator (so all
 * existing `navigation.navigate('Editor' | 'Terminal' | …)` calls keep
 * working), but the chrome around them is rebuilt to mirror VS Code:
 *
 *   ┌───────────────────────────────────────────────┐
 *   │ ▰ Go IDE                         Explorer      │  title bar (#3C3C3C)
 *   ├──┬────────────────────────────────────────────┤
 *   │▰ │                                             │  activity bar (#333333)
 *   │▰ │            active screen (#1E1E1E)          │  on the left, icons
 *   │▰ │                                             │
 *   │⚙ │                                             │
 *   ├──┴────────────────────────────────────────────┤
 *   │ ⌥ main   on-device          Go  UTF-8  Ln 1   │  status bar (#007ACC)
 *   └───────────────────────────────────────────────┘
 *
 * The activity bar is rendered as the navigator's `tabBar`; it is
 * absolutely-positioned on the left edge so it takes no column space,
 * and `sceneContainerStyle` pads the scene to the right of it.
 */
export type RootTabParamList = {
  Projects: undefined;
  Editor: {workspaceID?: string; filePath?: string} | undefined;
  Terminal: undefined;
  Actions: undefined;
  Settings: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

const ACTIVITY_W = 48;
const TITLEBAR_H = 40;
const STATUSBAR_H = 24;

type RouteName = keyof RootTabParamList;

// VS Code chrome palette (Dark+ / Light+). The activity bar and status
// bar colours are fixed by the editor and don't follow the accent.
const CHROME = {
  dark: {
    titleBg: '#3C3C3C',
    titleFg: '#CCCCCC',
    activityBg: '#333333',
    iconIdle: '#858585',
    iconActive: '#FFFFFF',
    activeBorder: '#FFFFFF',
    sceneBg: '#1E1E1E',
    statusBg: '#007ACC',
    statusFg: '#FFFFFF',
    border: '#2D2D2D',
  },
  light: {
    titleBg: '#DDDDDD',
    titleFg: '#333333',
    activityBg: '#F3F3F3',
    iconIdle: '#616161',
    iconActive: '#1E1E1E',
    activeBorder: '#1E1E1E',
    sceneBg: '#FFFFFF',
    statusBg: '#007ACC',
    statusFg: '#FFFFFF',
    border: '#E5E5E5',
  },
};

type Chrome = typeof CHROME.dark;

// Activity-bar destinations. `glyph` is a MaterialCommunityIcons name
// chosen to read like VS Code's Codicons. Settings is pinned to the
// bottom of the bar, the way the gear sits at the foot of VS Code's.
const PRIMARY: Array<{route: RouteName; glyph: string; label: string}> = [
  {route: 'Projects', glyph: 'file-document-multiple-outline', label: 'Explorer'},
  {route: 'Editor', glyph: 'code-tags', label: 'Editor'},
  {route: 'Terminal', glyph: 'console', label: 'Terminal'},
  {route: 'Actions', glyph: 'play-circle-outline', label: 'Run'},
];
const FOOTER: Array<{route: RouteName; glyph: string; label: string}> = [
  {route: 'Settings', glyph: 'cog-outline', label: 'Settings'},
];

const TITLES: Record<RouteName, string> = {
  Projects: 'Explorer',
  Editor: 'Editor',
  Terminal: 'Terminal',
  Actions: 'Run',
  Settings: 'Settings',
};

// Tracks the active activity-bar item so the title/status bars (which
// live outside the navigator) can label the current view.
const ShellCtx = createContext<(r: RouteName) => void>(() => {});

const LOGO = require('../assets/logo.png');

function ActivityBar({state, navigation}: BottomTabBarProps): React.JSX.Element {
  const {themeName} = useThemeControls();
  const insets = useSafeAreaInsets();
  const ch = CHROME[themeName === 'light' ? 'light' : 'dark'];
  const setActive = useContext(ShellCtx);

  const current = state.routes[state.index].name as RouteName;
  useEffect(() => setActive(current), [current, setActive]);

  const renderItem = (item: {route: RouteName; glyph: string; label: string}) => {
    const focused = current === item.route;
    return (
      <TouchableOpacity
        key={item.route}
        accessibilityRole="button"
        accessibilityLabel={item.label}
        accessibilityState={focused ? {selected: true} : {}}
        onPress={() => {
          if (!focused) {
            navigation.navigate(item.route as never);
          }
        }}
        style={styles.activityItem}>
        {focused && (
          <View
            style={[styles.activeBar, {backgroundColor: ch.activeBorder}]}
          />
        )}
        <Icon
          name={item.glyph}
          size={26}
          color={focused ? ch.iconActive : ch.iconIdle}
        />
      </TouchableOpacity>
    );
  };

  return (
    <View
      style={[
        styles.activityBar,
        {
          backgroundColor: ch.activityBg,
          borderRightColor: ch.border,
          paddingBottom: insets.bottom + STATUSBAR_H,
        },
      ]}>
      <View>{PRIMARY.map(renderItem)}</View>
      <View>{FOOTER.map(renderItem)}</View>
    </View>
  );
}

function TitleBar({
  ch,
  topInset,
}: {
  ch: Chrome;
  topInset: number;
}): React.JSX.Element {
  return (
    <View
      style={[
        styles.titleBar,
        {
          backgroundColor: ch.titleBg,
          borderBottomColor: ch.border,
          height: TITLEBAR_H + topInset,
          paddingTop: topInset,
        },
      ]}>
      <Image source={LOGO} style={styles.logo} resizeMode="contain" />
      <Text style={[styles.titleText, {color: ch.titleFg}]}>Go IDE</Text>
      <View style={{flex: 1}} />
      <Text style={[styles.titleHint, {color: ch.titleFg}]}>on-device</Text>
    </View>
  );
}

function StatusBar({
  ch,
  active,
  bottomInset,
}: {
  ch: Chrome;
  active: RouteName;
  bottomInset: number;
}): React.JSX.Element {
  return (
    <View
      style={[
        styles.statusBar,
        {
          backgroundColor: ch.statusBg,
          height: STATUSBAR_H + bottomInset,
          paddingBottom: bottomInset,
        },
      ]}>
      <View style={styles.statusSeg}>
        <Icon name="source-branch" size={13} color={ch.statusFg} />
        <Text style={[styles.statusText, {color: ch.statusFg}]}>main</Text>
      </View>
      <View style={styles.statusSeg}>
        <Icon name="check-circle-outline" size={13} color={ch.statusFg} />
        <Text style={[styles.statusText, {color: ch.statusFg}]}>0</Text>
        <Icon
          name="alert-circle-outline"
          size={13}
          color={ch.statusFg}
          style={{marginLeft: 8}}
        />
        <Text style={[styles.statusText, {color: ch.statusFg}]}>0</Text>
      </View>
      <View style={{flex: 1}} />
      <Text style={[styles.statusText, {color: ch.statusFg}]}>{TITLES[active]}</Text>
      <Text style={[styles.statusText, {color: ch.statusFg, marginLeft: 14}]}>Go</Text>
      <Text style={[styles.statusText, {color: ch.statusFg, marginLeft: 14}]}>
        UTF-8
      </Text>
    </View>
  );
}

export function BottomTabs(): React.JSX.Element {
  const {themeName} = useThemeControls();
  const insets = useSafeAreaInsets();
  const ch = CHROME[themeName === 'light' ? 'light' : 'dark'];
  const [active, setActive] = useState<RouteName>('Projects');

  return (
    <ShellCtx.Provider value={setActive}>
      <View style={[styles.shell, {backgroundColor: ch.sceneBg}]}>
        <TitleBar ch={ch} topInset={insets.top} />
        <View style={styles.body}>
          <Tab.Navigator
            screenOptions={{headerShown: false}}
            sceneContainerStyle={{
              backgroundColor: ch.sceneBg,
              paddingLeft: ACTIVITY_W,
            }}
            tabBar={props => <ActivityBar {...props} />}>
            <Tab.Screen name="Projects" component={HomeScreen} />
            <Tab.Screen name="Editor" component={EditorScreen} />
            <Tab.Screen name="Terminal" component={TerminalScreen} />
            <Tab.Screen name="Actions" component={ActionsScreen} />
            <Tab.Screen name="Settings" component={SettingsScreen} />
          </Tab.Navigator>
        </View>
        <StatusBar ch={ch} active={active} bottomInset={insets.bottom} />
      </View>
    </ShellCtx.Provider>
  );
}

const styles = StyleSheet.create({
  shell: {flex: 1},
  body: {flex: 1},
  titleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  logo: {width: 22, height: 22, marginRight: 8},
  titleText: {fontSize: 13, fontWeight: '600'},
  titleHint: {fontSize: 11, opacity: 0.8},
  // The activity bar overlays the left edge of the scene. position:absolute
  // means it claims no column height, so the scene fills the full body and
  // `sceneContainerStyle.paddingLeft` reserves the gutter.
  activityBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: ACTIVITY_W,
    borderRightWidth: StyleSheet.hairlineWidth,
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  activityItem: {
    width: ACTIVITY_W,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeBar: {position: 'absolute', left: 0, top: 8, bottom: 8, width: 2},
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  statusSeg: {flexDirection: 'row', alignItems: 'center', marginRight: 14},
  statusText: {fontSize: 11, marginLeft: 4},
});
