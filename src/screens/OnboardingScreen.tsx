import React, {useRef, useState} from 'react';
import {
  Dimensions,
  FlatList,
  StyleSheet,
  Text,
  View,
  ViewToken,
} from 'react-native';
import {CommonActions, useNavigation} from '@react-navigation/native';
import {useT} from '../i18n';
import {useSettingsControls} from '../settings/SettingsContext';
import {useWorkspaceReload, useWorkspaceStore} from '../workspace/react';
import {seedDemoWorkspace} from '../workspace/seedDemo';
import {useThemeColors} from '../theme';
import {wiredBorder, wiredFont, wiredSpace, wiredType} from '../theme/wired';
import {Hairline, HardButton, Kicker} from '../components/wired';

interface Slide {
  id: string;
  kicker: string;
  title: string;
  body: string;
  /** Issue number used as a giant display digit on the slide,
   * mirroring a magazine cover's "Issue 02" tag. Plain text, no
   * decorative glyphs (the user explicitly asked for emoji-free
   * surfaces). */
  pageNo: string;
}

const {width} = Dimensions.get('window');

/**
 * First-run onboarding. WIRED look — no decorative emoji glyphs the
 * size of a forearm, no animated illustrations. Three text-first
 * slides modeled after a magazine front page: kicker → display
 * headline → deck. Copy is rewritten for the actual workflow a
 * developer will use (project → editor → terminal → build).
 */
export default function OnboardingScreen(): React.JSX.Element {
  const t = useT();
  const c = useThemeColors();
  const {update} = useSettingsControls();
  const workspaceStore = useWorkspaceStore();
  const reloadWorkspaces = useWorkspaceReload();
  const navigation = useNavigation();
  const [index, setIndex] = useState(0);
  const ref = useRef<FlatList<Slide>>(null);

  const slides: Slide[] = [
    {
      id: 's1',
      kicker: t('onboarding.s1.kicker', 'Issue 01 · Editor'),
      title: t('onboarding.s1.title', 'Write Go on your phone.'),
      body: t(
        'onboarding.s1.body',
        'Create a project, open `main.go`, and the on-device parser keeps the outline live as you type.',
      ),
      pageNo: '01',
    },
    {
      id: 's2',
      kicker: t('onboarding.s2.kicker', 'Issue 02 · Terminal'),
      title: t('onboarding.s2.title', 'A terminal in every tab.'),
      body: t(
        'onboarding.s2.body',
        'The bottom bar puts a real shell one tap from anywhere — even mid-edit. Run scripts, install Go packages, and (on Android) hand off to Termux when installed.',
      ),
      pageNo: '02',
    },
    {
      id: 's3',
      kicker: t('onboarding.s3.kicker', 'Issue 03 · Build'),
      title: t('onboarding.s3.title', 'Build, test, vet — locally.'),
      body: t(
        'onboarding.s3.body',
        'Use Termux for `go build / test / vet` on Android. iOS uses a closed-registry runner. No cloud needed.',
      ),
      pageNo: '03',
    },
  ];

  const onViewableChanged = useRef(
    ({viewableItems}: {viewableItems: ViewToken[]}) => {
      if (viewableItems.length > 0) {
        const i = viewableItems[0].index;
        if (typeof i === 'number') {setIndex(i);}
      }
    },
  ).current;

  const next = () => {
    if (index < slides.length - 1) {
      ref.current?.scrollToIndex({index: index + 1, animated: true});
      setIndex(index + 1);
    } else {
      finish();
    }
  };

  const finish = () => {
    void (async () => {
      try {
        const seeded = await seedDemoWorkspace(workspaceStore);
        if (seeded.created) {reloadWorkspaces();}
      } catch {
        // best-effort; failing to seed shouldn't block onboarding
      }
      await update({onboarded: true});
      // Stack.Navigator's initialRouteName only fires on mount, so we
      // dispatch a reset so the user can't go back to Onboarding via
      // the system Back gesture.
      navigation.dispatch(
        CommonActions.reset({index: 0, routes: [{name: 'Main'}]}),
      );
    })();
  };

  return (
    <View style={[styles.container, {backgroundColor: c.paper}]}>
      <View style={styles.masthead}>
        <Text style={[styles.title, {color: c.ink}]}>Codex</Text>
        <Text style={[styles.mastheadSub, {color: c.caption}]}>
          Go IDE · on-device · Android
        </Text>
      </View>
      <Hairline />

      <FlatList
        ref={ref}
        data={slides}
        keyExtractor={s => s.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableChanged}
        viewabilityConfig={{itemVisiblePercentThreshold: 60}}
        renderItem={({item}) => (
          <View style={[styles.slide, {width}]}>
            <Text
              style={[
                styles.pageNo,
                {color: c.accent, fontFamily: wiredFont.mono},
              ]}>
              {item.pageNo}
            </Text>
            <Kicker text={item.kicker} tone="muted" />
            <Text style={[styles.title, {color: c.ink}]}>{item.title}</Text>
            <Text style={[styles.body, {color: c.caption}]}>{item.body}</Text>
          </View>
        )}
      />

      {/* Page-counter as a mono kicker, e.g. "PAGE 02 / 03" — replaces
          the legacy round-dot indicator. */}
      <View style={styles.pageRow}>
        <Kicker
          text={`Page ${String(index + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`}
          tone="muted"
        />
      </View>

      <Hairline />
      <View style={styles.actions}>
        <HardButton
          label={t('onboarding.skip', 'Skip')}
          onPress={finish}
          style={{flex: 1}}
        />
        <HardButton
          label={
            index < slides.length - 1
              ? t('onboarding.next', 'Next')
              : t('onboarding.start', 'Get started')
          }
          variant="filled"
          onPress={next}
          style={{flex: 2}}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1},
  masthead: {
    paddingHorizontal: wiredSpace.lg,
    paddingTop: wiredSpace.xl,
    paddingBottom: wiredSpace.md,
  },
  mastheadSub: {fontSize: 12, marginTop: 2},
  slide: {
    paddingHorizontal: wiredSpace.xl,
    paddingTop: wiredSpace.xxl,
    gap: wiredSpace.md,
  },
  pageNo: {
    fontSize: 96,
    fontWeight: '700',
    marginBottom: wiredSpace.lg,
    letterSpacing: -2,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    marginTop: wiredSpace.xs,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    marginTop: wiredSpace.sm,
    maxWidth: 360,
  },
  pageRow: {
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.md,
    alignItems: 'flex-start',
  },
  actions: {
    flexDirection: 'row',
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.lg,
    gap: wiredSpace.sm,
  },
});
