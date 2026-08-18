import React from 'react';
import {View, ViewStyle} from 'react-native';
import {colors} from '../theme';

/**
 * Hand-built vector icon set drawn purely with <View> primitives — no emoji and
 * no external icon font/SVG dependency. Every glyph is monochrome and tinted by
 * `color`, so it adapts to the surrounding text colour. `cut` is the contrast
 * colour used to "punch" detail out of a filled shape (e.g. the warning "!").
 *
 * Ported from the Ruby IDE; the `ruby` diamond is replaced by a `go` glyph
 * (a rounded square in the Go cyan).
 */
export type IconName =
  | 'folder'
  | 'newFolder'
  | 'package'
  | 'play'
  | 'stop'
  | 'keyboard'
  | 'terminal'
  | 'search'
  | 'format'
  | 'plus'
  | 'refresh'
  | 'trash'
  | 'warning'
  | 'file'
  | 'go'
  | 'close'
  | 'clipboard'
  | 'dot';

interface Props {
  name: IconName;
  size?: number;
  color?: string;
  cut?: string;
}

const Icon: React.FC<Props> = ({name, size = 18, color = colors.text, cut = colors.bgSidebar}) => {
  const s = size;
  const th = Math.max(1.5, Math.round(s * 0.09));
  const bar = (st: ViewStyle, key?: string) => (
    <View key={key} style={[{position: 'absolute', backgroundColor: color}, st]} />
  );
  const ring = (st: ViewStyle, key?: string) => (
    <View
      key={key}
      style={[{position: 'absolute', borderColor: color, borderWidth: th, backgroundColor: 'transparent'}, st]}
    />
  );
  const wrap = (children: React.ReactNode) => <View style={{width: s, height: s}}>{children}</View>;

  switch (name) {
    case 'plus':
      return wrap(
        <>
          {bar({left: s * 0.15, top: s * 0.5 - th / 2, width: s * 0.7, height: th, borderRadius: th}, 'h')}
          {bar({top: s * 0.15, left: s * 0.5 - th / 2, height: s * 0.7, width: th, borderRadius: th}, 'v')}
        </>,
      );

    case 'close':
      return wrap(
        <>
          {bar({left: s * 0.14, top: s * 0.5 - th / 2, width: s * 0.72, height: th, borderRadius: th, transform: [{rotate: '45deg'}]}, 'a')}
          {bar({left: s * 0.14, top: s * 0.5 - th / 2, width: s * 0.72, height: th, borderRadius: th, transform: [{rotate: '-45deg'}]}, 'b')}
        </>,
      );

    case 'dot':
      return wrap(bar({left: s * 0.5 - s * 0.18, top: s * 0.5 - s * 0.18, width: s * 0.36, height: s * 0.36, borderRadius: s * 0.18}));

    case 'go':
      // Rounded square monogram in the Go cyan.
      return wrap(
        bar({left: s * 0.22, top: s * 0.22, width: s * 0.56, height: s * 0.56, borderRadius: s * 0.18}),
      );

    case 'play':
      return wrap(
        <View
          style={{
            position: 'absolute',
            left: s * 0.34,
            top: s * 0.2,
            width: 0,
            height: 0,
            borderTopWidth: s * 0.3,
            borderBottomWidth: s * 0.3,
            borderLeftWidth: s * 0.46,
            borderTopColor: 'transparent',
            borderBottomColor: 'transparent',
            borderLeftColor: color,
          }}
        />,
      );

    case 'stop':
      return wrap(bar({left: s * 0.28, top: s * 0.28, width: s * 0.44, height: s * 0.44, borderRadius: 2}));

    case 'folder':
      return wrap(
        <>
          {bar({left: s * 0.14, top: s * 0.26, width: s * 0.32, height: s * 0.14, borderTopLeftRadius: 2, borderTopRightRadius: 2}, 'tab')}
          {ring({left: s * 0.14, top: s * 0.34, width: s * 0.66, height: s * 0.4, borderRadius: 2}, 'body')}
        </>,
      );

    case 'newFolder':
      return wrap(
        <>
          {bar({left: s * 0.1, top: s * 0.22, width: s * 0.3, height: s * 0.12, borderTopLeftRadius: 2, borderTopRightRadius: 2}, 'tab')}
          {ring({left: s * 0.1, top: s * 0.3, width: s * 0.58, height: s * 0.38, borderRadius: 2}, 'body')}
          {bar({left: s * 0.56, top: s * 0.66, width: s * 0.34, height: th, borderRadius: th}, 'ph')}
          {bar({left: s * 0.73 - th / 2, top: s * 0.49, width: th, height: s * 0.34, borderRadius: th}, 'pv')}
        </>,
      );

    case 'package':
      return wrap(
        <>
          {ring({left: s * 0.18, top: s * 0.18, width: s * 0.64, height: s * 0.64, borderRadius: 2}, 'box')}
          {bar({left: s * 0.18, top: s * 0.5 - th / 2, width: s * 0.64, height: th}, 'mid')}
          {bar({left: s * 0.5 - th / 2, top: s * 0.18, width: th, height: s * 0.32}, 'flap')}
        </>,
      );

    case 'search':
      return wrap(
        <>
          {ring({left: s * 0.14, top: s * 0.14, width: s * 0.46, height: s * 0.46, borderRadius: s * 0.23}, 'lens')}
          {bar({left: s * 0.55, top: s * 0.62, width: s * 0.3, height: th, borderRadius: th, transform: [{rotate: '45deg'}]}, 'handle')}
        </>,
      );

    case 'format':
      return wrap(
        <>
          {bar({left: s * 0.16, top: s * 0.26, width: s * 0.68, height: th, borderRadius: th}, 'l1')}
          {bar({left: s * 0.16, top: s * 0.44, width: s * 0.5, height: th, borderRadius: th}, 'l2')}
          {bar({left: s * 0.16, top: s * 0.62, width: s * 0.68, height: th, borderRadius: th}, 'l3')}
          {bar({left: s * 0.16, top: s * 0.8, width: s * 0.4, height: th, borderRadius: th}, 'l4')}
        </>,
      );

    case 'terminal':
      return wrap(
        <>
          {ring({left: s * 0.1, top: s * 0.18, width: s * 0.8, height: s * 0.64, borderRadius: 3}, 'scr')}
          {bar({left: s * 0.24, top: s * 0.38, width: s * 0.2, height: th, borderRadius: th, transform: [{rotate: '40deg'}]}, 'c1')}
          {bar({left: s * 0.24, top: s * 0.5, width: s * 0.2, height: th, borderRadius: th, transform: [{rotate: '-40deg'}]}, 'c2')}
          {bar({left: s * 0.5, top: s * 0.6, width: s * 0.24, height: th, borderRadius: th}, 'us')}
        </>,
      );

    case 'keyboard':
      return wrap(
        <>
          {ring({left: s * 0.06, top: s * 0.3, width: s * 0.88, height: s * 0.4, borderRadius: 3}, 'body')}
          {bar({left: s * 0.18, top: s * 0.42, width: s * 0.1, height: th}, 'k1')}
          {bar({left: s * 0.34, top: s * 0.42, width: s * 0.1, height: th}, 'k2')}
          {bar({left: s * 0.5, top: s * 0.42, width: s * 0.1, height: th}, 'k3')}
          {bar({left: s * 0.66, top: s * 0.42, width: s * 0.1, height: th}, 'k4')}
          {bar({left: s * 0.3, top: s * 0.56, width: s * 0.4, height: th}, 'space')}
        </>,
      );

    case 'refresh':
      return wrap(
        <>
          {ring({left: s * 0.2, top: s * 0.2, width: s * 0.6, height: s * 0.6, borderRadius: s * 0.3, borderTopColor: 'transparent'}, 'arc')}
          <View
            key="head"
            style={{
              position: 'absolute',
              right: s * 0.16,
              top: s * 0.1,
              width: 0,
              height: 0,
              borderTopWidth: s * 0.12,
              borderBottomWidth: s * 0.12,
              borderLeftWidth: s * 0.18,
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
              borderLeftColor: color,
            }}
          />
        </>,
      );

    case 'trash':
      return wrap(
        <>
          {bar({left: s * 0.4, top: s * 0.16, width: s * 0.2, height: th, borderRadius: th}, 'handle')}
          {bar({left: s * 0.18, top: s * 0.26, width: s * 0.64, height: th, borderRadius: th}, 'lid')}
          {ring({left: s * 0.26, top: s * 0.32, width: s * 0.48, height: s * 0.46, borderTopWidth: 0, borderBottomLeftRadius: 3, borderBottomRightRadius: 3}, 'can')}
          {bar({left: s * 0.42, top: s * 0.42, width: Math.max(1, th * 0.7), height: s * 0.26}, 'i1')}
          {bar({left: s * 0.55, top: s * 0.42, width: Math.max(1, th * 0.7), height: s * 0.26}, 'i2')}
        </>,
      );

    case 'warning':
      return wrap(
        <>
          <View
            key="tri"
            style={{
              position: 'absolute',
              left: s * 0.05,
              bottom: s * 0.1,
              width: 0,
              height: 0,
              borderLeftWidth: s * 0.45,
              borderRightWidth: s * 0.45,
              borderBottomWidth: s * 0.74,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
              borderBottomColor: color,
            }}
          />
          <View key="bang" style={{position: 'absolute', top: s * 0.4, left: s * 0.5 - th / 2, width: th, height: s * 0.22, backgroundColor: cut, borderRadius: th}} />
          <View key="bdot" style={{position: 'absolute', top: s * 0.68, left: s * 0.5 - th / 2, width: th, height: th, backgroundColor: cut, borderRadius: th}} />
        </>,
      );

    case 'clipboard':
      return wrap(
        <>
          {ring({left: s * 0.22, top: s * 0.16, width: s * 0.56, height: s * 0.7, borderRadius: 3}, 'board')}
          {bar({left: s * 0.38, top: s * 0.1, width: s * 0.24, height: s * 0.12, borderRadius: 2}, 'clip')}
          {bar({left: s * 0.32, top: s * 0.42, width: s * 0.36, height: Math.max(1, th * 0.7)}, 'l1')}
          {bar({left: s * 0.32, top: s * 0.56, width: s * 0.36, height: Math.max(1, th * 0.7)}, 'l2')}
        </>,
      );

    case 'file':
      return wrap(
        <>
          {ring({left: s * 0.22, top: s * 0.12, width: s * 0.56, height: s * 0.76, borderRadius: 2}, 'sheet')}
          {bar({left: s * 0.32, top: s * 0.4, width: s * 0.36, height: Math.max(1, th * 0.7)}, 't1')}
          {bar({left: s * 0.32, top: s * 0.55, width: s * 0.36, height: Math.max(1, th * 0.7)}, 't2')}
          {bar({left: s * 0.32, top: s * 0.7, width: s * 0.24, height: Math.max(1, th * 0.7)}, 't3')}
        </>,
      );

    default:
      return wrap(null);
  }
};

export default Icon;
