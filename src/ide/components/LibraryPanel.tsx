import React from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {colors} from '../theme';
import {Library} from '../fs/libraries';
import Icon from './Icon';

interface Props {
  libs: Library[];
  busy: boolean;
  onDelete: (lib: Library) => void;
}

const LibraryPanel: React.FC<Props> = ({libs, busy, onDelete}) => {
  return (
    <ScrollView style={styles.container} horizontal={false} contentContainerStyle={{paddingBottom: 20}}>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View style={{minWidth: '100%'}}>
          {libs.length === 0 ? (
            <Text style={styles.empty}>
              {busy ? 'Working…' : 'No modules yet. Tap + to `go get` a module from a path or URL.'}
            </Text>
          ) : (
            libs.map(lib => (
              <TouchableOpacity
                key={lib.path}
                style={styles.row}
                activeOpacity={0.7}
                onLongPress={() => onDelete(lib)}>
                <View style={styles.icon}>
                  <Icon name="package" size={16} color={colors.text} />
                </View>
                <View style={styles.meta}>
                  <Text style={styles.name} numberOfLines={1}>
                    {lib.name}
                  </Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {lib.version || 'required'} · hold to remove
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => onDelete(lib)}
                  hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                  style={styles.del}>
                  <Icon name="trash" size={17} color={colors.red} />
                </TouchableOpacity>
              </TouchableOpacity>
            ))
          )}
        </View>
      </ScrollView>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1},
  empty: {color: colors.textDim, fontSize: 12, padding: 12, lineHeight: 18},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  icon: {width: 20, alignItems: 'center', marginRight: 8},
  meta: {flex: 1, paddingRight: 10},
  name: {color: colors.text, fontSize: 13},
  sub: {color: colors.textDim, fontSize: 10, marginTop: 1},
  del: {padding: 2},
});

export default LibraryPanel;
