import React from 'react';
import {View, ViewStyle} from 'react-native';
import {useThemeColors} from '../../theme';

/** A 1-pixel rule between sections. The WIRED system uses these
 * everywhere a card / shadow would otherwise live. */
export function Hairline({
  style,
  inverse = false,
}: {
  style?: ViewStyle;
  inverse?: boolean;
}): React.JSX.Element {
  const c = useThemeColors();
  return (
    <View
      style={[
        {
          height: 1,
          backgroundColor: inverse ? c.paper : c.hairline,
          opacity: inverse ? 0.2 : 1,
        },
        style,
      ]}
    />
  );
}
