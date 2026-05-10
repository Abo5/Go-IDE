import React, {useMemo, useState} from 'react';
import {
  SafeAreaView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {ActionManifest, ActionCategory} from '../core/types';
import {useActions} from '../core/react';
import {ActionListItem} from '../components/ActionListItem';
import {localized} from '../utils/localizedString';
import {RootStackParamList} from '../App';
import {useThemeColors} from '../theme';
import {wiredBorder, wiredFont, wiredSpace, wiredType} from '../theme/wired';
import {Hairline, Kicker} from '../components/wired';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const CATEGORY_ORDER: ActionCategory[] = [
  'pdf',
  'image',
  'text',
  'workspace',
  'developer',
  'utility',
];

const CATEGORY_LABEL: Record<ActionCategory, string> = {
  pdf: 'PDF',
  image: 'Images',
  text: 'Text',
  workspace: 'Workspace',
  developer: 'Developer',
  utility: 'Utility',
};

export default function ActionsScreen(): React.JSX.Element {
  const [query, setQuery] = useState('');
  const all = useActions();
  const navigation = useNavigation<Nav>();
  const c = useThemeColors();

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? all.filter(m =>
          localized(m.displayName).toLowerCase().includes(q) ||
          m.id.toLowerCase().includes(q),
        )
      : all;

    const byCategory = new Map<ActionCategory, ActionManifest[]>();
    for (const m of filtered) {
      const list = byCategory.get(m.category) ?? [];
      list.push(m);
      byCategory.set(m.category, list);
    }
    return CATEGORY_ORDER
      .filter(c => byCategory.has(c))
      .map(c => ({
        title: CATEGORY_LABEL[c],
        data: byCategory.get(c)!.sort((a, b) =>
          localized(a.displayName).localeCompare(localized(b.displayName)),
        ),
      }));
  }, [all, query]);

  const onPick = (manifest: ActionManifest) => {
    navigation.navigate('ActionRun', {actionID: manifest.id});
  };

  return (
    <SafeAreaView style={[styles.container, {backgroundColor: c.paper}]}>
      <View style={styles.head}>
        <Text style={[styles.title, {color: c.ink}]}>Actions</Text>
      </View>
      <Hairline />

      <View style={styles.searchWrap}>
        <TextInput
          style={[
            styles.search,
            {borderColor: c.ink, color: c.ink, fontFamily: wiredFont.mono},
          ]}
          placeholder="Search actions…"
          placeholderTextColor={c.disabled}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search actions"
        />
      </View>
      <Hairline />

      <SectionList
        sections={sections}
        keyExtractor={item => item.id}
        ItemSeparatorComponent={() => <Hairline />}
        SectionSeparatorComponent={() => <Hairline />}
        renderItem={({item}) => (
          <ActionListItem manifest={item} onPress={onPick} />
        )}
        renderSectionHeader={({section: {title, data}}) => (
          <View style={[styles.sectionHead, {backgroundColor: c.paper}]}>
            <Kicker text={`${title} · ${data.length}`} tone="muted" />
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Kicker text="No matches" tone="muted" />
            <Text style={[styles.empty, {color: c.caption}]}>
              No actions match “{query}”.
            </Text>
          </View>
        }
        stickySectionHeadersEnabled
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1},
  head: {
    paddingHorizontal: wiredSpace.lg,
    paddingTop: wiredSpace.lg,
    paddingBottom: wiredSpace.md,
  },
  title: {...wiredType.displayMid, marginTop: wiredSpace.xs},
  searchWrap: {
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.sm,
  },
  search: {
    borderWidth: wiredBorder.hairline,
    paddingHorizontal: wiredSpace.md,
    paddingVertical: 10,
    fontSize: 14,
  },
  sectionHead: {
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.sm,
  },
  emptyWrap: {alignItems: 'center', paddingVertical: wiredSpace.xxl, gap: wiredSpace.sm},
  empty: {textAlign: 'center', ...wiredType.bodySmall, paddingHorizontal: wiredSpace.xl},
});
