import React from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {ActionManifest} from '../core/types';
import {useActions} from '../core/react';
import {ActionListItem} from './ActionListItem';

export interface ActionPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  onPick: (manifest: ActionManifest) => void;
  /** Filter actions whose first input accepts this MIME type. */
  mime?: string;
  title?: string;
}

export function ActionPickerSheet({
  visible,
  onClose,
  onPick,
  mime,
  title = 'Choose Action',
}: ActionPickerSheetProps): React.JSX.Element {
  const actions = useActions({mime});

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={styles.backdropTouch}
          activeOpacity={1}
          onPress={onClose}
          accessibilityLabel="Close picker"
        />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            {mime ? <Text style={styles.subtitle}>{mime}</Text> : null}
          </View>
          <FlatList
            data={actions}
            keyExtractor={item => item.id}
            renderItem={({item}) => (
              <ActionListItem
                manifest={item}
                onPress={m => {
                  onPick(m);
                  onClose();
                }}
              />
            )}
            ListEmptyComponent={
              <Text style={styles.empty}>
                No actions accept this file type.
              </Text>
            }
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)'},
  backdropTouch: {flex: 1},
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '80%',
    paddingBottom: 24,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#D1D1D6',
    marginVertical: 8,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000000',
  },
  subtitle: {
    fontSize: 13,
    color: '#8E8E93',
    marginTop: 2,
  },
  empty: {
    textAlign: 'center',
    color: '#8E8E93',
    paddingVertical: 32,
  },
});
