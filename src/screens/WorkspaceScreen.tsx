import React, {useCallback, useState} from 'react';
import {
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {
  useActiveWorkspaceID,
  useWorkspaceFiles,
  useWorkspaceReload,
  useWorkspaceStore,
  useWorkspaces,
} from '../workspace/react';
import {WorkspaceFile} from '../workspace/types';
import {RootStackParamList} from '../App';
import {useThemeColors} from '../theme';
import {wiredBorder, wiredFont, wiredSpace, wiredType} from '../theme/wired';
import {Hairline, HardButton, Kicker} from '../components/wired';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * Workspace = file browser for a single project. WIRED look: paper
 * canvas, mono path crumb, hard-edged action row, hairline list. The
 * "Build" CTA is the only spot allowed to use the accent blue — it's
 * the action that costs money (cloud build).
 */
export default function WorkspaceScreen(): React.JSX.Element {
  const navigation = useNavigation<Nav>();
  const {id: activeID} = useActiveWorkspaceID();
  const allWorkspaces = useWorkspaces();
  const active = allWorkspaces.find(w => w.id === activeID);
  const store = useWorkspaceStore();
  const reload = useWorkspaceReload();
  const [dirPath, setDirPath] = useState('');
  const files = useWorkspaceFiles(activeID, dirPath);
  const [modalKind, setModalKind] = useState<'file' | 'dir' | null>(null);
  const [newName, setNewName] = useState('');
  const c = useThemeColors();

  const enter = useCallback(
    (file: WorkspaceFile) => {
      if (file.isDirectory) {
        setDirPath(file.path);
        return;
      }
      navigation.navigate('Editor', {
        workspaceID: file.workspaceID,
        filePath: file.path,
      });
    },
    [navigation],
  );

  const goUp = useCallback(() => {
    if (!dirPath) {return;}
    const parts = dirPath.split('/');
    parts.pop();
    setDirPath(parts.join('/'));
  }, [dirPath]);

  const create = useCallback(async () => {
    if (!activeID || !modalKind) {return;}
    const trimmed = newName.trim();
    if (!trimmed) {return;}
    const path = dirPath ? `${dirPath}/${trimmed}` : trimmed;
    try {
      if (modalKind === 'file') {
        await store.writeFile({workspaceID: activeID, path, content: ''});
      } else {
        await store.createDirectory({workspaceID: activeID, path});
      }
      reload();
      setNewName('');
      setModalKind(null);
    } catch (e) {
      Alert.alert('Failed', (e as Error).message);
    }
  }, [activeID, modalKind, newName, dirPath, store, reload]);

  const remove = useCallback(
    (file: WorkspaceFile) => {
      Alert.alert(
        file.isDirectory ? 'Delete folder?' : 'Delete file?',
        file.path,
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              await store.deleteFile(file.workspaceID, file.path);
              reload();
            },
          },
        ],
      );
    },
    [reload, store],
  );

  if (!active) {
    return (
      <View style={[styles.container, styles.center, {backgroundColor: c.paper}]}>
        <Kicker text="No active project" tone="muted" />
        <Text style={[styles.emptyText, {color: c.caption, marginTop: wiredSpace.sm}]}>
          Pick a project from the Projects tab.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, {backgroundColor: c.paper}]}>
      <View style={styles.header}>
        <Text style={[styles.title, {color: c.ink}]}>{active.name}</Text>
        <Text
          style={[
            styles.path,
            {color: c.caption, fontFamily: wiredFont.mono},
          ]}
          numberOfLines={1}>
          {dirPath ? `~/${dirPath}` : '~/'}
        </Text>
      </View>
      <Hairline />

      <View style={styles.actions}>
        {dirPath ? (
          <HardButton label="Up" onPress={goUp} compact />
        ) : null}
        <HardButton label="+ File" onPress={() => setModalKind('file')} compact />
        <HardButton label="+ Folder" onPress={() => setModalKind('dir')} compact />
        <View style={{flex: 1}} />
        <HardButton
          label="Term"
          onPress={() => navigation.navigate('TerminalDetail' as never)}
          compact
        />
        <HardButton
          label="Build"
          variant="filled"
          tone="accent"
          compact
          onPress={() =>
            navigation.navigate('ActionRun', {
              actionID: 'com.codex.actions.cloud_build_go',
            })
          }
        />
      </View>
      <Hairline />

      <FlatList
        data={files}
        keyExtractor={f => f.path}
        ItemSeparatorComponent={() => <Hairline />}
        renderItem={({item}) => (
          <TouchableOpacity
            style={styles.row}
            onPress={() => enter(item)}
            onLongPress={() => remove(item)}>
            <Text
              style={[
                styles.icon,
                {
                  color: item.isDirectory ? c.accent : c.caption,
                  fontFamily: wiredFont.mono,
                },
              ]}>
              {item.isDirectory ? 'DIR' : 'FILE'}
            </Text>
            <View style={styles.rowMain}>
              <Text
                style={[
                  styles.rowName,
                  {color: c.ink, fontFamily: wiredFont.mono},
                ]}>
                {basename(item.path)}
              </Text>
              <Text
                style={[
                  styles.rowMeta,
                  {color: c.caption, fontFamily: wiredFont.mono},
                ]}>
                {item.isDirectory
                  ? 'FOLDER'
                  : `${item.sizeBytes}B · ${formatRelative(item.updatedAt)}`}
              </Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Kicker text="Empty" tone="muted" />
            <Text style={[styles.emptyText, {color: c.caption}]}>
              Long-press a file to delete · Tap a folder to enter it.
            </Text>
          </View>
        }
      />

      <Modal visible={modalKind !== null} transparent animationType="fade">
        <View style={[styles.modalBackdrop, {backgroundColor: 'rgba(0,0,0,0.55)'}]}>
          <View
            style={[
              styles.modalCard,
              {backgroundColor: c.paper, borderColor: c.ink},
            ]}>
            <Kicker
              text={modalKind === 'file' ? 'New file' : 'New folder'}
              tone="ink"
            />
            <TextInput
              autoFocus
              value={newName}
              onChangeText={setNewName}
              placeholder={modalKind === 'file' ? 'main.go' : 'pkg'}
              placeholderTextColor={c.disabled}
              style={[
                styles.modalInput,
                {borderColor: c.ink, color: c.ink, fontFamily: wiredFont.mono},
              ]}
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={create}
            />
            <View style={styles.modalRow}>
              <HardButton
                label="Cancel"
                onPress={() => {
                  setNewName('');
                  setModalKind(null);
                }}
                style={{flex: 1}}
              />
              <HardButton
                label="Create"
                variant="filled"
                onPress={create}
                style={{flex: 1}}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function basename(p: string): string {
  const parts = p.split('/');
  return parts[parts.length - 1];
}

function formatRelative(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'JUST NOW';
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)}M AGO`;
  if (diff < 24 * 60 * 60_000) return `${Math.floor(diff / 3_600_000)}H AGO`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  }).toUpperCase();
}

const styles = StyleSheet.create({
  container: {flex: 1},
  center: {alignItems: 'center', justifyContent: 'center', padding: wiredSpace.lg},
  header: {
    paddingHorizontal: wiredSpace.lg,
    paddingTop: wiredSpace.lg,
    paddingBottom: wiredSpace.sm,
  },
  title: {...wiredType.displayMid, marginTop: wiredSpace.xs},
  path: {...wiredType.code, marginTop: wiredSpace.xs},
  actions: {
    flexDirection: 'row',
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.sm,
    gap: wiredSpace.sm,
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.md,
  },
  icon: {
    width: 38,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  rowMain: {flex: 1},
  rowName: {fontSize: 14, fontWeight: '500'},
  rowMeta: {...wiredType.meta, marginTop: 2, textTransform: 'uppercase'},
  emptyWrap: {alignItems: 'center', paddingVertical: wiredSpace.xxl, gap: wiredSpace.sm},
  emptyText: {textAlign: 'center', paddingHorizontal: wiredSpace.xl, ...wiredType.bodySmall},
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: wiredSpace.lg,
  },
  modalCard: {
    borderWidth: wiredBorder.hard,
    padding: wiredSpace.lg,
    gap: wiredSpace.md,
  },
  modalInput: {
    borderWidth: wiredBorder.hairline,
    paddingHorizontal: wiredSpace.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  modalRow: {flexDirection: 'row', gap: wiredSpace.sm},
});
