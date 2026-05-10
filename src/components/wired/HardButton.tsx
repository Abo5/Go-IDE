import React from 'react';
import {StyleSheet, Text, TouchableOpacity, ViewStyle} from 'react-native';
import {useThemeColors} from '../../theme';
import {wiredBorder, wiredSpace, wiredType} from '../../theme/wired';

/**
 * Primary action button in the WIRED idiom: paper background, 2px hard
 * black border, square corners, ALL CAPS sans label. There is exactly
 * one variant (filled / outline) and one tone (ink). Keep it boring.
 */
export interface HardButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'filled' | 'outline';
  /** When true, the button shrinks to fit its text. */
  compact?: boolean;
  /** Accent variant — uses the single blue. Reserved for the most
   * important CTA on the screen. Don't use more than one per view. */
  tone?: 'ink' | 'accent' | 'danger';
  disabled?: boolean;
  style?: ViewStyle;
  /** Optional override for the screen-reader label. Defaults to the
   * visible text. */
  accessibilityLabel?: string;
  testID?: string;
}

export function HardButton({
  label,
  onPress,
  variant = 'outline',
  compact = false,
  tone = 'ink',
  disabled = false,
  style,
  accessibilityLabel,
  testID,
}: HardButtonProps): React.JSX.Element {
  const c = useThemeColors();
  const accent =
    tone === 'accent' ? c.accent : tone === 'danger' ? c.danger : c.ink;
  const bg =
    variant === 'filled' ? accent : c.paper;
  const fg =
    variant === 'filled' ? c.paper : accent;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{disabled}}
      testID={testID}
      style={[
        styles.btn,
        {
          backgroundColor: bg,
          borderColor: accent,
          opacity: disabled ? 0.4 : 1,
          paddingHorizontal: compact ? wiredSpace.md : wiredSpace.lg,
        },
        style,
      ]}>
      <Text style={[styles.label, {color: fg}]}>{label.toUpperCase()}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderWidth: wiredBorder.hard,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 0,
  },
  label: {
    ...wiredType.buttonLabel,
  },
});
