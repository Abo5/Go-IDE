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
  useWorkspaceReload,
  useWorkspaces,
  useWorkspaceStore,
} from '../workspace/react';
import {Workspace} from '../workspace/types';
import {RootStackParamList} from '../App';
import {useThemeColors} from '../theme';
import {wiredBorder, wiredFont, wiredSpace, wiredType} from '../theme/wired';
import {HardButton, Hairline, Kicker} from '../components/wired';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const SAMPLE_GOMOD = 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("hello")\n}\n';

/**
 * "Projects" tab. WIRED-broadsheet style: paper canvas, ALL-CAPS mono
 * kickers, hairline-separated rows, 2px solid CTAs. The screen renames
 * "workspaces" → "projects" in user-facing copy because that matches
 * how programmers actually talk about a folder of code; the internal
 * `WorkspaceStore` API keeps the historical name.
 */
export default function HomeScreen(): React.JSX.Element {
  const navigation = useNavigation<Nav>();
  const workspaces = useWorkspaces();
  const store = useWorkspaceStore();
  const reload = useWorkspaceReload();
  const {setID: setActive} = useActiveWorkspaceID();
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const c = useThemeColors();

  const openProject = useCallback(
    (ws: Workspace) => {
      setActive(ws.id);
      navigation.navigate('Workspace');
    },
    [navigation, setActive],
  );

  const createProject = useCallback(async () => {
    const name = newName.trim();
    if (!name) {return;}
    const id = `ws_${Math.random().toString(36).slice(2, 10)}`;
    try {
      const ws = await store.createWorkspace({id, name});
      await store.writeFile({
        workspaceID: ws.id,
        path: 'main.go',
        content: SAMPLE_GOMOD,
      });
      reload();
      setNewName('');
      setCreateOpen(false);
      openProject(ws);
    } catch (e) {
      Alert.alert('Could not create project', (e as Error).message);
    }
  }, [newName, store, reload, openProject]);

  const deleteProject = useCallback(
    (ws: Workspace) => {
      Alert.alert(
        'Delete project?',
        `"${ws.name}" and all its files will be removed.`,
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              await store.deleteWorkspace(ws.id);
              reload();
            },
          },
        ],
      );
    },
    [reload, store],
  );

  return (
    <View style={[styles.container, {backgroundColor: c.paper}]}>
      <View style={styles.masthead}>
        <Text style={[styles.title, {color: c.ink}]}>Projects</Text>
        <Text style={[styles.subtitle, {color: c.caption}]}>
          Go IDE · on-device
        </Text>
      </View>
      <Hairline />

      <View style={styles.actionsRow}>
        <HardButton
          label="+ New project"
          onPress={() => setCreateOpen(true)}
          variant="filled"
          style={{flex: 1.4}}
        />
        <HardButton
          label="Activity"
          onPress={() => navigation.navigate('Activity')}
          style={{flex: 1}}
        />
        <HardButton
          label="Pipelines"
          onPress={() => navigation.navigate('Workflows')}
          style={{flex: 1}}
        />
      </View>
      <Hairline />

      <View style={styles.sectionHead}>
        <Kicker text={`Recent · ${workspaces.length}`} tone="muted" />
      </View>

      <FlatList
        data={workspaces}
        keyExtractor={ws => ws.id}
        ItemSeparatorComponent={() => <Hairline />}
        renderItem={({item}) => (
          <TouchableOpacity
            style={styles.row}
            onPress={() => openProject(item)}
            onLongPress={() => deleteProject(item)}
            accessibilityRole="button"
            accessibilityLabel={item.name}
            accessibilityHint="Long-press to delete">
            <View style={styles.rowMain}>
              <Text style={[styles.rowTitle, {color: c.ink}]}>{item.name}</Text>
              <Text
                style={[
                  styles.rowMeta,
                  {color: c.caption, fontFamily: wiredFont.mono},
                ]}>
                {formatRelative(item.updatedAt)}
              </Text>
            </View>
            <Text style={[styles.chevron, {color: c.caption}]}>→</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Kicker text="No projects yet" tone="muted" />
            <Text style={[styles.emptyText, {color: c.caption}]}>
              Tap “+ New project” to start. A `main.go` will be staged for you.
            </Text>
          </View>
        }
      />

      <Modal visible={createOpen} transparent animationType="fade">
        <View style={[styles.modalBackdrop, {backgroundColor: 'rgba(0,0,0,0.55)'}]}>
          <View
            style={[
              styles.modalCard,
              {backgroundColor: c.paper, borderColor: c.ink},
            ]}>
            <Kicker text="New project" tone="ink" />
            <TextInput
              autoFocus
              value={newName}
              onChangeText={setNewName}
              placeholder="e.g. hello-world"
              placeholderTextColor={c.disabled}
              style={[
                styles.modalInput,
                {
                  borderColor: c.ink,
                  color: c.ink,
                  fontFamily: wiredFont.mono,
                },
              ]}
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={createProject}
            />
            <View style={styles.modalRow}>
              <HardButton
                label="Cancel"
                onPress={() => {
                  setNewName('');
                  setCreateOpen(false);
                }}
                style={{flex: 1}}
              />
              <HardButton
                label="Create"
                variant="filled"
                onPress={createProject}
                style={{flex: 1}}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** Mono UPPERCASE relative timestamp — "12 MIN AGO" / "3 HRS AGO" /
 * "MAR 14". */
function formatRelative(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'JUST NOW';
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)} MIN AGO`;
  if (diff < 24 * 60 * 60_000) return `${Math.floor(diff / 3_600_000)} HRS AGO`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  }).toUpperCase();
}

const styles = StyleSheet.create({
  container: {flex: 1},
  masthead: {
    paddingHorizontal: wiredSpace.lg,
    paddingTop: wiredSpace.lg,
    paddingBottom: wiredSpace.md,
  },
  title: {
    ...wiredType.displayHero,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.md,
    gap: wiredSpace.sm,
  },
  sectionHead: {
    paddingHorizontal: wiredSpace.lg,
    paddingTop: wiredSpace.lg,
    paddingBottom: wiredSpace.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.md,
  },
  rowMain: {flex: 1},
  rowTitle: {
    ...wiredType.uiHeading,
    fontWeight: '700',
  },
  rowMeta: {
    ...wiredType.meta,
    marginTop: 2,
    textTransform: 'uppercase',
  },
  chevron: {fontSize: 18, marginLeft: wiredSpace.sm},
  empty: {alignItems: 'center', paddingVertical: wiredSpace.xxl, gap: wiredSpace.sm},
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
