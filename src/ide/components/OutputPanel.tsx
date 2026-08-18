import React from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View, ActivityIndicator} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import {colors} from '../theme';
import Icon from './Icon';

export interface OutputLine {
  text: string;
  kind: 'stdout' | 'stderr' | 'info' | 'cmd';
}

interface Props {
  lines: OutputLine[];
  running: boolean;
  onClear: () => void;
  onClose?: () => void;
  height: number;
}

function colorFor(kind: OutputLine['kind']): string {
  switch (kind) {
    case 'stderr':
      return colors.red;
    case 'info':
      return colors.textDim;
    case 'cmd':
      return colors.green;
    default:
      return colors.text;
  }
}

const OutputPanel: React.FC<Props> = ({lines, running, onClear, onClose, height}) => {
  return (
    <View style={[styles.container, {height}]}>
      <View style={styles.header}>
        <Text style={styles.title}>OUTPUT</Text>
        {running && <ActivityIndicator size="small" color={colors.accent} style={styles.spinner} />}
        <View style={{flex: 1}} />
        <TouchableOpacity
          onPress={() => Clipboard.setString(lines.map(l => l.text).join('\n'))}
          hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
          style={{marginRight: 16}}>
          <Text style={styles.clear}>Copy</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onClear} hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
          <Text style={styles.clear}>Clear</Text>
        </TouchableOpacity>
        {onClose && (
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
            style={{marginLeft: 16}}>
            <Icon name="close" size={13} color={colors.textDim} />
          </TouchableOpacity>
        )}
      </View>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {lines.length === 0 ? (
          <Text style={styles.placeholder}>Output will appear here. Press Run.</Text>
        ) : (
          lines.map((l, i) => (
            <Text key={i} selectable style={[styles.line, {color: colorFor(l.kind)}]}>
              {l.text}
            </Text>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {backgroundColor: colors.bgPanel, borderTopWidth: 1, borderTopColor: colors.border},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 30,
    backgroundColor: colors.bgSidebar,
  },
  title: {color: colors.text, fontSize: 11, letterSpacing: 1, fontWeight: '600'},
  spinner: {marginLeft: 8},
  clear: {color: colors.textDim, fontSize: 12},
  body: {flex: 1},
  bodyContent: {padding: 10},
  line: {fontFamily: 'monospace', fontSize: 12, lineHeight: 17},
  placeholder: {color: colors.textDim, fontSize: 12, fontFamily: 'monospace'},
});

export default OutputPanel;
