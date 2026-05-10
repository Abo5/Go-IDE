import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {ActionManifest} from '../core/types';
import {localized} from '../utils/localizedString';
import {useThemeColors} from '../theme';
import {wiredFont, wiredSpace, wiredType} from '../theme/wired';

export interface ActionListItemProps {
  manifest: ActionManifest;
  onPress: (manifest: ActionManifest) => void;
  trailing?: React.ReactNode;
}

/**
 * One row in the actions list. WIRED-style: uppercase mono category
 * tag in a hairline box (no fill), bold sans title, monospace
 * description. The category "colour bar" of the legacy design has been
 * dropped — colour was decorative, not semantic, and the WIRED system
 * forbids invented hues. ADR-0007 tracks the rule.
 */
const CATEGORY_LABEL: Record<string, string> = {
  pdf: 'PDF',
  image: 'IMG',
  text: 'TXT',
  workspace: 'WS',
  developer: 'DEV',
  utility: 'UTIL',
};

export function ActionListItem({manifest, onPress, trailing}: ActionListItemProps): React.JSX.Element {
  const name = localized(manifest.displayName, manifest.id);
  const desc = localized(manifest.description);
  const c = useThemeColors();
  const tag = CATEGORY_LABEL[manifest.category] ?? manifest.category.slice(0, 4).toUpperCase();

  return (
    <TouchableOpacity
      onPress={() => onPress(manifest)}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityHint={desc || undefined}
      style={[styles.row, {backgroundColor: c.paper}]}>
      <View style={[styles.tag, {borderColor: c.ink}]}>
        <Text style={[styles.tagText, {color: c.ink, fontFamily: wiredFont.mono}]}>
          {tag}
        </Text>
      </View>
      <View style={styles.body}>
        <Text style={[styles.title, {color: c.ink}]} numberOfLines={1}>
          {name}
        </Text>
        {desc ? (
          <Text
            style={[
              styles.subtitle,
              {color: c.caption, fontFamily: wiredFont.mono},
            ]}
            numberOfLines={2}>
            {desc}
          </Text>
        ) : null}
      </View>
      {trailing ?? (
        <Text style={[styles.chevron, {color: c.caption}]}>→</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: wiredSpace.md,
    paddingHorizontal: wiredSpace.lg,
  },
  tag: {
    width: 44,
    height: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: wiredSpace.md,
  },
  tagText: {
    ...wiredType.kicker,
    fontSize: 10,
  },
  body: {flex: 1},
  title: {...wiredType.uiHeading},
  subtitle: {...wiredType.bodySmall, marginTop: 2, fontSize: 12},
  chevron: {fontSize: 18, marginLeft: wiredSpace.sm},
});
