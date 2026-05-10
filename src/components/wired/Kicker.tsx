import React from 'react';
import {StyleSheet, Text, TextStyle, View, ViewStyle} from 'react-native';
import {useThemeColors} from '../../theme';
import {wiredType} from '../../theme/wired';

/**
 * Small inline label / eyebrow. Was the WIRED-broadsheet "kicker" with
 * mono ALL-CAPS + tracking; under the VS Code redesign it's now plain
 * sentence-case 11 px text in caption colour by default. The
 * component name is kept so existing callers don't have to change.
 *
 * Accepts the same `tone` set as before so `Kicker tone="accent"` still
 * means "use the focus blue".
 */
export interface KickerProps {
  text: string;
  tone?: 'ink' | 'accent' | 'muted' | 'inverse';
  style?: TextStyle;
  containerStyle?: ViewStyle;
  /** Legacy WIRED prop. Now a no-op — kept so existing call sites
   * compile. The 2-px ribbon above the text was a print-magazine
   * affordance and has no analogue in VS Code chrome. */
  barAbove?: boolean;
}

export function Kicker({
  text,
  tone = 'muted',
  style,
  containerStyle,
}: KickerProps): React.JSX.Element {
  const c = useThemeColors();
  const colour =
    tone === 'accent' ? c.accent
      : tone === 'muted' ? c.caption
      : tone === 'inverse' ? c.paper
      : c.ink;
  return (
    <View style={[styles.wrap, containerStyle]}>
      <Text
        style={[styles.text, {color: colour}, style]}
        numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {flexDirection: 'column'},
  text: {
    ...wiredType.kicker,
  },
});
