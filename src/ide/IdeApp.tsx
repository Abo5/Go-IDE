import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Alert,
  Modal,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import {colors, ACTIVITY_BAR_WIDTH, SIDEBAR_WIDTH} from './theme';
import Editor, {EditorHandle} from './components/Editor';
import FileTree from './components/FileTree';
import OutputPanel, {OutputLine} from './components/OutputPanel';
import LibraryPanel from './components/LibraryPanel';
import Icon, {IconName} from './components/Icon';
import {
  WORKSPACE_DIR,
  FileNode,
  ensureWorkspace,
  listTree,
  readFile,
  writeFile,
  createFile,
  createFolder,
  renamePath,
  deletePath,
} from './fs/workspace';
import Clipboard from '@react-native-clipboard/clipboard';
import {Library, listLibraries, deleteLibrary, addLibrary} from './fs/libraries';
import {ensureStorageAccess, ensureTermuxRunPermission, openTermuxPlayStore} from './native/permissions';
import {runGoFile, goVersion} from './native/run';
import {isTermuxInstalled, openTermux} from '../native/termux';

interface Tab {
  path: string;
  name: string;
  content: string;
  dirty: boolean;
}

type SideView = 'explorer' | 'libraries';

export default function IdeApp(): React.JSX.Element {
  const editorRef = useRef<EditorHandle>(null);
  const liveContent = useRef<string>('');
  const editorReady = useRef(false);

  const [tree, setTree] = useState<FileNode[]>([]);
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [view, setView] = useState<SideView>('explorer');
  const [output, setOutput] = useState<OutputLine[]>([]);
  const [outputOpen, setOutputOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [cursor, setCursor] = useState({line: 1, column: 1});
  const [termuxOk, setTermuxOk] = useState<boolean | null>(null);
  const [goLabel, setGoLabel] = useState('Go');
  const [newItem, setNewItem] = useState<{kind: 'file' | 'folder'; dir: string} | null>(null);
  const [newName, setNewName] = useState('');
  const [renameTarget, setRenameTarget] = useState<FileNode | null>(null);
  const [renameName, setRenameName] = useState('');
  const [libs, setLibs] = useState<Library[]>([]);
  const [addLibOpen, setAddLibOpen] = useState(false);
  const [libSpec, setLibSpec] = useState('');
  const [libBusy, setLibBusy] = useState(false);
  const [stdin, setStdin] = useState('');
  const [inputOpen, setInputOpen] = useState(false);
  const [fontSize, setFontSizeState] = useState(14);

  const changeFont = (delta: number) => {
    setFontSizeState(prev => {
      const next = Math.min(28, Math.max(8, prev + delta));
      editorRef.current?.setFontSize(next);
      return next;
    });
  };

  const active = activeIdx >= 0 ? tabs[activeIdx] : undefined;

  const log = useCallback((kind: OutputLine['kind'], text: string) => {
    setOutput(prev => [...prev, ...text.split('\n').map(t => ({kind, text: t}))]);
  }, []);

  const refreshTree = useCallback(async () => {
    try {
      setTree(await listTree());
    } catch (e: any) {
      log('stderr', `Cannot read workspace: ${e?.message || e}`);
    }
  }, [log]);

  const refreshLibs = useCallback(async () => {
    try {
      setLibs(await listLibraries());
    } catch (e: any) {
      log('stderr', `Cannot read modules: ${e?.message || e}`);
    }
  }, [log]);

  const confirmAddLib = useCallback(async () => {
    const spec = libSpec.trim();
    setAddLibOpen(false);
    setLibSpec('');
    if (!spec) {return;}
    setOutputOpen(true);
    setLibBusy(true);
    log('cmd', `$ go get ${spec}`);
    try {
      if (!(await ensureTermuxRunPermission())) {
        throw new Error('Missing Termux RUN_COMMAND permission — grant it in Android settings.');
      }
      const res = await addLibrary(spec, m => log('info', m));
      log('info', `✓ Added '${res.name}'.`);
      log('info', `Use it in your code:  import "${res.name}"  — then press ▶ Run.`);
      await refreshLibs();
    } catch (e: any) {
      const msg = String(e?.message || e);
      if (/allow-external-apps/i.test(msg)) {
        const fixCmd =
          'mkdir -p ~/.termux && echo "allow-external-apps=true" >> ~/.termux/termux.properties && termux-reload-settings';
        Clipboard.setString(fixCmd);
        log('stderr', 'Termux blocked it — enable "allow-external-apps" (one-time).');
        log('info', 'The fix command was copied to your clipboard: open Termux, paste, Enter, then try again.');
        Alert.alert('Enable Termux external apps', 'Fix command copied to clipboard — paste it in Termux, press Enter, then add the module again.', [
          {text: 'Later', style: 'cancel'},
          {text: 'Open Termux', onPress: () => void openTermux()},
        ]);
      } else {
        log('stderr', `go get failed: ${msg}`);
      }
    } finally {
      setLibBusy(false);
    }
  }, [libSpec, log, refreshLibs]);

  const removeLib = useCallback(
    (lib: Library) => {
      Alert.alert(lib.name, 'Remove this module?', [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLibrary(lib.path);
              await refreshLibs();
            } catch (e: any) {
              log('stderr', `Remove failed: ${e?.message || e}`);
            }
          },
        },
      ]);
    },
    [log, refreshLibs],
  );

  const pushToEditor = (content: string) => {
    liveContent.current = content;
    if (editorReady.current) {
      editorRef.current?.setValue(content);
    }
  };

  // Bootstrap
  useEffect(() => {
    (async () => {
      await ensureStorageAccess();
      try {
        await ensureWorkspace();
      } catch (e: any) {
        log('stderr', `Workspace init failed: ${e?.message || e}`);
        log('info', 'On Android 11+, grant "All files access" in Settings, then reopen.');
      }
      const treeNodes = await listTree().catch(() => [] as FileNode[]);
      setTree(treeNodes);
      await refreshLibs();

      // Auto-open main.go (or the first .go file) so the editor always has a
      // real, runnable file — otherwise the editor shows Monaco's placeholder
      // while the tab bar says "No file open" and Run silently no-ops.
      const pick =
        treeNodes.find(n => !n.isDir && n.name === 'main.go') ||
        treeNodes.find(n => !n.isDir && n.name.endsWith('.go'));
      if (pick) {
        openFile(pick);
        setSidebarOpen(true); // keep the Explorer visible on first launch
      }

      const ok = await isTermuxInstalled();
      setTermuxOk(ok);
      if (ok) {
        log('info', 'Termux found. Press ▶ Run to `go run` the active file.');
        try {
          const v = await goVersion();
          const m = /go version (go\S+)/.exec(v.stdout || '');
          if (m) {
            setGoLabel(m[1]);
            log('info', `${m[1]} ready.`);
          } else {
            log('info', 'Tip: in Termux run `pkg install golang` to get the Go toolchain.');
          }
        } catch {
          /* ignore */
        }
      } else {
        log('info', 'Install Termux (F-Droid) + `pkg install golang` to run Go on-device.');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openFile = useCallback(
    async (node: FileNode) => {
      if (node.isDir) {return;}
      setSidebarOpen(false);
      const existing = tabs.findIndex(t => t.path === node.path);
      if (existing >= 0) {
        setActiveIdx(existing);
        pushToEditor(tabs[existing].content);
        return;
      }
      try {
        const content = await readFile(node.path);
        const tab: Tab = {path: node.path, name: node.name, content, dirty: false};
        setActiveIdx(tabs.length);
        setTabs(prev => [...prev, tab]);
        pushToEditor(content);
        editorRef.current?.setLanguage(node.name.endsWith('.go') ? 'go' : 'plaintext');
      } catch (e: any) {
        log('stderr', `Cannot open ${node.name}: ${e?.message || e}`);
      }
    },
    [tabs, log],
  );

  const onEditorChange = useCallback(
    (value: string) => {
      liveContent.current = value;
      setTabs(prev => prev.map((t, i) => (i === activeIdx ? {...t, content: value, dirty: true} : t)));
    },
    [activeIdx],
  );

  const saveActive = useCallback(async (): Promise<boolean> => {
    if (!active) {return false;}
    try {
      await writeFile(active.path, liveContent.current);
      const saved = liveContent.current;
      setTabs(prev => prev.map((t, i) => (i === activeIdx ? {...t, dirty: false, content: saved} : t)));
      return true;
    } catch (e: any) {
      log('stderr', `Save failed: ${e?.message || e}`);
      return false;
    }
  }, [active, activeIdx, log]);

  const runActive = useCallback(async () => {
    if (!active) {
      setOutputOpen(true);
      log('info', 'No file open. Tap a .go file in the Explorer (folder icon), then press Run.');
      Alert.alert('No file open', 'Open a .go file from the Explorer (the folder icon on the left), then press Run.');
      return;
    }
    if (!active.name.endsWith('.go')) {
      setOutputOpen(true);
      log('info', `Run is for .go files only (current file: ${active.name}).`);
      Alert.alert('Not a Go file', `"${active.name}" is not a .go file. Open a .go file to run it.`);
      return;
    }
    await saveActive();
    setOutputOpen(true);
    setRunning(true);

    const ok = await isTermuxInstalled();
    setTermuxOk(ok);
    if (!ok) {
      log('stderr', 'Termux is not installed — needed to run Go on-device.');
      log('info', 'Install Termux from F-Droid, then `pkg install golang`.');
      setRunning(false);
      return;
    }
    const permOk = await ensureTermuxRunPermission();
    if (!permOk) {
      log('stderr', 'Missing the Termux RUN_COMMAND permission.');
      log('info', 'Grant it in Android Settings → Apps → Go IDE → Permissions. If it is not listed, install Termux first then reinstall Go IDE.');
      log('info', 'In Termux also set `allow-external-apps=true` in ~/.termux/termux.properties, then run `termux-reload-settings`.');
      setRunning(false);
      return;
    }
    log('cmd', `$ go run ${active.name}`);
    try {
      const res = await runGoFile(active.path, stdin);
      const errBlob = `${res.errorMessage || ''}\n${res.stderr || ''}`;

      // Termux refuses external commands until the user opts in. We cannot set
      // this for them (it lives in Termux's private storage), but we can copy
      // the one-time fix command and open Termux so it's a paste-and-Enter.
      if (/allow-external-apps/i.test(errBlob)) {
        const fixCmd =
          'mkdir -p ~/.termux && echo "allow-external-apps=true" >> ~/.termux/termux.properties && termux-reload-settings';
        Clipboard.setString(fixCmd);
        log('stderr', 'Termux blocked the command — "allow-external-apps" is not enabled (one-time setup).');
        log('info', 'The fix command was copied to your clipboard. Steps:');
        log('info', '  1) Open Termux   2) long-press → Paste   3) press Enter   4) return here and press Run again.');
        log('cmd', fixCmd);
        Alert.alert(
          'Enable Termux external apps',
          'A one-time Termux setting is required. The fix command was copied to your clipboard — open Termux, paste it, press Enter, then come back and press Run again.',
          [
            {text: 'Later', style: 'cancel'},
            {text: 'Open Termux', onPress: () => void openTermux()},
          ],
        );
        return;
      }

      if (res.stdout) {log('stdout', res.stdout.replace(/\n$/, ''));}
      if (res.stderr) {log('stderr', res.stderr.replace(/\n$/, ''));}
      if (res.errorMessage) {log('stderr', res.errorMessage);}
      if (/go: command not found|go: not found|not found.*\bgo\b/i.test(errBlob)) {
        log('info', 'Go toolchain missing — in Termux run: pkg install golang');
      }
      log('info', `[process exited with code ${res.exitCode}]`);
    } catch (e: any) {
      const msg = String(e?.message || e);
      log('stderr', `Execution error: ${msg}`);
      if (/permission|denial|denied/i.test(msg)) {
        log('info', 'Termux permission issue: enable `allow-external-apps=true` in ~/.termux/termux.properties (then `termux-reload-settings`), and grant Go IDE the RUN_COMMAND permission in Android settings.');
      } else {
        log('info', 'Fix: open Termux → enable "Allow external apps" in ~/.termux/termux.properties.');
      }
    } finally {
      setRunning(false);
    }
  }, [active, saveActive, log, stdin]);

  const doCloseTab = (idx: number) => {
    const prevActivePath = active?.path;
    const remaining = tabs.filter((_, i) => i !== idx);
    setTabs(remaining);
    // Keep the user on the same file when they close a *different* tab.
    const keepIdx = remaining.findIndex(t => t.path === prevActivePath);
    if (keepIdx >= 0) {
      setActiveIdx(keepIdx);
      return; // editor already shows the active file — don't disturb it
    }
    // The active tab itself was closed — fall back to a neighbour.
    const nextIdx = Math.min(idx, remaining.length - 1);
    setActiveIdx(nextIdx);
    if (remaining[nextIdx]) {
      pushToEditor(remaining[nextIdx].content);
      editorRef.current?.setLanguage(remaining[nextIdx].name.endsWith('.go') ? 'go' : 'plaintext');
    } else {
      pushToEditor('');
    }
  };

  const closeTab = (idx: number) => {
    const tab = tabs[idx];
    if (!tab?.dirty) {
      doCloseTab(idx);
      return;
    }
    Alert.alert(tab.name, 'You have unsaved changes.', [
      {text: 'Cancel', style: 'cancel'},
      {text: "Don't save", style: 'destructive', onPress: () => doCloseTab(idx)},
      {
        text: 'Save',
        onPress: async () => {
          if (idx === activeIdx) {
            const ok = await saveActive();
            if (ok) {doCloseTab(idx);}
          } else {
            try {
              await writeFile(tab.path, tab.content);
              doCloseTab(idx);
            } catch (e: any) {
              log('stderr', `Save failed: ${e?.message || e}`);
            }
          }
        },
      },
    ]);
  };

  const confirmDelete = (node: FileNode) => {
    Alert.alert(node.name, 'Delete this item?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deletePath(node.path);
            const wasActive = active?.path;
            const remaining = tabs.filter(
              t => t.path !== node.path && !t.path.startsWith(node.path + '/'),
            );
            setTabs(remaining);
            // If the deleted file was open, move off it so the editor never
            // shows a file that no longer exists.
            const keepIdx = remaining.findIndex(t => t.path === wasActive);
            if (keepIdx >= 0) {
              setActiveIdx(keepIdx);
            } else {
              const nextIdx = remaining.length - 1;
              setActiveIdx(nextIdx);
              if (remaining[nextIdx]) {
                pushToEditor(remaining[nextIdx].content);
                editorRef.current?.setLanguage(
                  remaining[nextIdx].name.endsWith('.go') ? 'go' : 'plaintext',
                );
              } else {
                pushToEditor('');
              }
            }
            await refreshTree();
          } catch (e: any) {
            log('stderr', `Delete failed: ${e?.message || e}`);
          }
        },
      },
    ]);
  };

  const onLongPressNode = (node: FileNode) => {
    const options: any[] = [];
    if (node.isDir) {
      options.push({
        text: 'New File…',
        onPress: () => {
          setNewName('');
          setNewItem({kind: 'file', dir: node.path});
        },
      });
      options.push({
        text: 'New Folder…',
        onPress: () => {
          setNewName('');
          setNewItem({kind: 'folder', dir: node.path});
        },
      });
    }
    options.push({
      text: 'Rename…',
      onPress: () => {
        setRenameName(node.name);
        setRenameTarget(node);
      },
    });
    options.push({text: 'Delete', style: 'destructive', onPress: () => confirmDelete(node)});
    options.push({text: 'Cancel', style: 'cancel'});
    Alert.alert(node.name, node.isDir ? 'Folder' : 'File', options);
  };

  const confirmNewItem = async () => {
    const cfg = newItem;
    let name = newName.trim();
    setNewItem(null);
    setNewName('');
    if (!cfg || !name) {return;}
    try {
      if (cfg.kind === 'folder') {
        await createFolder(name, cfg.dir);
        await refreshTree();
        log('info', `Created folder ${name}`);
      } else {
        if (!/\./.test(name)) {name += '.go';}
        const path = await createFile(name, cfg.dir);
        await refreshTree();
        await openFile({name, path, isDir: false});
      }
    } catch (e: any) {
      log('stderr', `Create failed: ${e?.message || e}`);
    }
  };

  const confirmRename = async () => {
    const node = renameTarget;
    const name = renameName.trim();
    setRenameTarget(null);
    setRenameName('');
    if (!node || !name || name === node.name) {return;}
    const parent = node.path.slice(0, node.path.lastIndexOf('/'));
    const newPath = `${parent}/${name}`;
    try {
      await renamePath(node.path, newPath);
      setTabs(prev =>
        prev.map(t => {
          if (t.path === node.path) {return {...t, path: newPath, name};}
          if (t.path.startsWith(node.path + '/')) {
            return {...t, path: newPath + t.path.slice(node.path.length)};
          }
          return t;
        }),
      );
      await refreshTree();
      log('info', `Renamed to ${name}`);
    } catch (e: any) {
      log('stderr', `Rename failed: ${e?.message || e}`);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bgTitleBar} />

      {/* Title bar */}
      <View style={styles.titleBar}>
        <Icon name="go" size={16} color={colors.go} />
        <Text style={styles.titleText}>  Go IDE</Text>
        <View style={{flex: 1}} />
        <ToolButton
          icon="clipboard"
          onPress={async () => {
            if (!active) {
              log('info', 'Open a file first.');
              return;
            }
            const text = await Clipboard.getString();
            if (text) {
              editorRef.current?.paste(text);
            } else {
              log('info', 'Clipboard is empty.');
            }
          }}
        />
        <ToolButton
          icon="search"
          onPress={() => {
            if (!active) {
              log('info', 'Open a file first.');
              return;
            }
            editorRef.current?.find();
          }}
        />
        <ToolButton
          icon="format"
          onPress={() => {
            if (!active) {
              log('info', 'Open a file first.');
              return;
            }
            editorRef.current?.format();
          }}
        />
        <ToolButton
          icon="file"
          onPress={async () => {
            if (!active) {return;}
            const ok = await saveActive();
            log('info', ok ? `Saved ${active.name}` : 'Nothing to save');
          }}
        />
        <TouchableOpacity style={styles.runBtn} onPress={runActive} disabled={running}>
          <Text style={styles.runBtnText}>{running ? '■ Running' : '▶ Run'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        {/* Activity bar */}
        <View style={styles.activityBar}>
          <ActivityIcon
            icon="folder"
            active={sidebarOpen && view === 'explorer'}
            onPress={() => {
              setSidebarOpen(s => (view === 'explorer' ? !s : true));
              setView('explorer');
            }}
          />
          <ActivityIcon
            icon="package"
            active={sidebarOpen && view === 'libraries'}
            onPress={() => {
              setSidebarOpen(s => (view === 'libraries' ? !s : true));
              setView('libraries');
              refreshLibs();
            }}
          />
          <ActivityIcon icon="play" active={false} onPress={runActive} />
          <ActivityIcon icon="keyboard" active={inputOpen} onPress={() => setInputOpen(o => !o)} />
          <View style={{flex: 1}} />
          <ActivityIcon icon="terminal" active={outputOpen} onPress={() => setOutputOpen(o => !o)} />
        </View>

        {/* Editor column */}
        <View style={styles.editorCol}>
          {/* Tabs */}
          <View style={styles.tabBar}>
            {tabs.length === 0 ? (
              <Text style={styles.noTab}>No file open</Text>
            ) : (
              tabs.map((t, i) => (
                <TouchableOpacity
                  key={t.path}
                  style={[styles.tab, i === activeIdx && styles.tabActive]}
                  onPress={() => {
                    setActiveIdx(i);
                    pushToEditor(t.content);
                    editorRef.current?.setLanguage(t.name.endsWith('.go') ? 'go' : 'plaintext');
                  }}>
                  <View style={{marginRight: 6}}>
                    <Icon
                      name={t.name.endsWith('.go') ? 'go' : 'file'}
                      size={12}
                      color={t.name.endsWith('.go') ? colors.go : colors.textDim}
                    />
                  </View>
                  <Text
                    style={[styles.tabText, i === activeIdx && styles.tabTextActive]}
                    numberOfLines={1}>
                    {t.name}
                  </Text>
                  <TouchableOpacity onPress={() => closeTab(i)} hitSlop={hit} style={{marginLeft: 8}}>
                    {t.dirty ? (
                      <Icon name="dot" size={12} color={colors.text} />
                    ) : (
                      <Icon name="close" size={11} color={colors.textDim} />
                    )}
                  </TouchableOpacity>
                </TouchableOpacity>
              ))
            )}
          </View>

          {/* Monaco */}
          <Editor
            ref={editorRef}
            onReady={() => {
              editorReady.current = true;
              editorRef.current?.setLanguage('go');
              if (active) {editorRef.current?.setValue(active.content);}
            }}
            onChange={onEditorChange}
            onCursor={(line, column) => setCursor({line, column})}
          />

          {inputOpen && (
            <View style={styles.inputPanel}>
              <Text style={styles.inputLabel}>STDIN (fed to os.Stdin)</Text>
              <TextInput
                style={styles.inputBox}
                value={stdin}
                onChangeText={setStdin}
                placeholder={'type input here, one value per line…'}
                placeholderTextColor={colors.textDim}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          )}

          {outputOpen && (
            <OutputPanel
              lines={output}
              running={running}
              onClear={() => setOutput([])}
              onClose={() => setOutputOpen(false)}
              height={inputOpen ? 150 : 220}
            />
          )}
        </View>

        {/* Floating sidebar */}
        {sidebarOpen && (
          <>
            <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setSidebarOpen(false)} />
            <View style={styles.sidebar}>
              {view === 'explorer' ? (
                <>
                  <View style={styles.sidebarHeader}>
                    <Text style={styles.sidebarTitle}>EXPLORER</Text>
                    <View style={{flex: 1}} />
                    <TouchableOpacity
                      onPress={() => {
                        setNewName('');
                        setNewItem({kind: 'file', dir: WORKSPACE_DIR});
                      }}
                      hitSlop={hit}>
                      <Icon name="plus" size={16} color={colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        setNewName('');
                        setNewItem({kind: 'folder', dir: WORKSPACE_DIR});
                      }}
                      hitSlop={hit}
                      style={{marginLeft: 14}}>
                      <Icon name="newFolder" size={16} color={colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={refreshTree} hitSlop={hit} style={{marginLeft: 14}}>
                      <Icon name="refresh" size={16} color={colors.text} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.folderName}>GOIDE</Text>
                  <FileTree nodes={tree} activePath={active?.path} onOpen={openFile} onLongPress={onLongPressNode} />
                </>
              ) : (
                <>
                  <View style={styles.sidebarHeader}>
                    <Text style={styles.sidebarTitle}>GO MODULES</Text>
                    <View style={{flex: 1}} />
                    <TouchableOpacity
                      onPress={() => {
                        setLibSpec('');
                        setAddLibOpen(true);
                      }}
                      hitSlop={hit}>
                      <Icon name="plus" size={16} color={colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={refreshLibs} hitSlop={hit} style={{marginLeft: 14}}>
                      <Icon name="refresh" size={16} color={colors.text} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.folderName}>go.mod requires</Text>
                  <LibraryPanel libs={libs} busy={libBusy} onDelete={removeLib} />
                </>
              )}
            </View>
          </>
        )}
      </View>

      {/* Status bar */}
      <View style={styles.statusBar}>
        <Text style={styles.statusText}>
          Ln {cursor.line}, Col {cursor.column}
        </Text>
        <TouchableOpacity onPress={() => changeFont(-1)} hitSlop={hit}>
          <Text style={styles.statusText}>A−</Text>
        </TouchableOpacity>
        <Text style={styles.statusText}>{fontSize}px</Text>
        <TouchableOpacity onPress={() => changeFont(1)} hitSlop={hit}>
          <Text style={styles.statusText}>A+</Text>
        </TouchableOpacity>
        <View style={{flex: 1}} />
        {termuxOk === false && (
          <TouchableOpacity onPress={openTermuxPlayStore} hitSlop={hit}>
            <Text style={styles.statusWarn}>⚠ Get Termux</Text>
          </TouchableOpacity>
        )}
        {active?.dirty && <Text style={styles.statusText}>● Unsaved</Text>}
        <Text style={styles.statusText}>{goLabel}</Text>
        <Text style={styles.statusText}>UTF-8</Text>
      </View>

      {/* New file / folder modal */}
      <Modal visible={newItem !== null} transparent animationType="fade" onRequestClose={() => setNewItem(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{newItem?.kind === 'folder' ? 'New folder' : 'New file'}</Text>
            <TextInput
              style={styles.modalInput}
              placeholder={newItem?.kind === 'folder' ? 'my_pkg' : 'example.go'}
              placeholderTextColor={colors.textDim}
              value={newName}
              onChangeText={setNewName}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={confirmNewItem}
            />
            <View style={styles.modalRow}>
              <TouchableOpacity
                onPress={() => {
                  setNewItem(null);
                  setNewName('');
                }}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmNewItem} style={styles.modalCreate}>
                <Text style={styles.modalCreateText}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Rename modal */}
      <Modal visible={renameTarget !== null} transparent animationType="fade" onRequestClose={() => setRenameTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Rename</Text>
            <TextInput
              style={styles.modalInput}
              placeholderTextColor={colors.textDim}
              value={renameName}
              onChangeText={setRenameName}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={confirmRename}
            />
            <View style={styles.modalRow}>
              <TouchableOpacity
                onPress={() => {
                  setRenameTarget(null);
                  setRenameName('');
                }}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmRename} style={styles.modalCreate}>
                <Text style={styles.modalCreateText}>Rename</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add-module modal */}
      <Modal visible={addLibOpen} transparent animationType="fade" onRequestClose={() => setAddLibOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Go module</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="github.com/fatih/color  ·  …@latest"
              placeholderTextColor={colors.textDim}
              value={libSpec}
              onChangeText={setLibSpec}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={confirmAddLib}
            />
            <Text style={styles.modalHint}>
              Runs `go get` in Termux and adds the module to go.mod. Needs the Go toolchain
              (`pkg install golang`) and network access.
            </Text>
            <View style={styles.modalRow}>
              <TouchableOpacity
                onPress={() => {
                  setAddLibOpen(false);
                  setLibSpec('');
                }}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmAddLib} style={styles.modalCreate}>
                <Text style={styles.modalCreateText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const hit = {top: 10, bottom: 10, left: 10, right: 10};

const ToolButton: React.FC<{icon: IconName; onPress: () => void}> = ({icon, onPress}) => (
  <TouchableOpacity style={styles.toolBtn} onPress={onPress} hitSlop={hit}>
    <Icon name={icon} size={17} color={colors.text} />
  </TouchableOpacity>
);

const ActivityIcon: React.FC<{icon: IconName; active: boolean; onPress: () => void}> = ({
  icon,
  active,
  onPress,
}) => (
  <TouchableOpacity style={styles.activityIcon} onPress={onPress}>
    <Icon name={icon} size={22} color={active ? colors.textBright : colors.textDim} />
    {active && <View style={styles.activityIndicator} />}
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: colors.bg},
  titleBar: {
    height: 38,
    backgroundColor: colors.bgTitleBar,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  titleText: {color: colors.textBright, fontSize: 13, fontWeight: '600'},
  runBtn: {backgroundColor: '#0e639c', borderRadius: 3, paddingHorizontal: 12, paddingVertical: 5, marginLeft: 4},
  runBtnText: {color: '#fff', fontSize: 12, fontWeight: '600'},
  toolBtn: {paddingHorizontal: 8, paddingVertical: 4, marginRight: 2},

  inputPanel: {backgroundColor: colors.bgPanel, borderTopWidth: 1, borderTopColor: colors.border},
  inputLabel: {
    color: colors.textDim,
    fontSize: 10,
    letterSpacing: 1,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 2,
    backgroundColor: colors.bgSidebar,
  },
  inputBox: {
    color: colors.text,
    fontFamily: 'monospace',
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 54,
    maxHeight: 110,
    textAlignVertical: 'top',
  },

  body: {flex: 1, flexDirection: 'row'},

  activityBar: {
    width: ACTIVITY_BAR_WIDTH,
    backgroundColor: colors.bgActivityBar,
    alignItems: 'center',
    paddingVertical: 8,
  },
  activityIcon: {width: ACTIVITY_BAR_WIDTH, height: 42, alignItems: 'center', justifyContent: 'center'},
  activityIndicator: {position: 'absolute', left: 0, top: 8, bottom: 8, width: 2, backgroundColor: colors.textBright},

  backdrop: {
    position: 'absolute',
    left: ACTIVITY_BAR_WIDTH,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    zIndex: 10,
  },
  sidebar: {
    position: 'absolute',
    left: ACTIVITY_BAR_WIDTH,
    top: 0,
    bottom: 0,
    width: SIDEBAR_WIDTH,
    backgroundColor: colors.bgSidebar,
    zIndex: 20,
    elevation: 16,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  sidebarHeader: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 12, paddingBottom: 6},
  sidebarTitle: {color: colors.textDim, fontSize: 11, letterSpacing: 1, fontWeight: '600'},
  folderName: {color: colors.text, fontSize: 12, fontWeight: '700', paddingHorizontal: 12, paddingVertical: 4},

  editorCol: {flex: 1, backgroundColor: colors.bg},
  tabBar: {flexDirection: 'row', backgroundColor: colors.bgSidebar, height: 32, alignItems: 'stretch'},
  noTab: {color: colors.textDim, fontSize: 12, alignSelf: 'center', paddingLeft: 12},
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    backgroundColor: colors.bgTab,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    maxWidth: 170,
  },
  tabActive: {backgroundColor: colors.bgTabActive},
  tabText: {color: colors.textDim, fontSize: 12, flexShrink: 1},
  tabTextActive: {color: colors.textBright},

  statusBar: {height: 22, backgroundColor: colors.bgStatusBar, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8},
  statusText: {color: '#fff', fontSize: 10, marginHorizontal: 5},
  statusWarn: {color: '#fff', fontSize: 11, marginHorizontal: 6, fontWeight: '700'},

  modalOverlay: {flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center'},
  modalCard: {width: 290, backgroundColor: colors.bgSidebar, borderRadius: 6, padding: 16},
  modalTitle: {color: colors.textBright, fontSize: 14, fontWeight: '600', marginBottom: 12},
  modalInput: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 3,
    color: colors.text,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  modalHint: {color: colors.textDim, fontSize: 11, lineHeight: 16, marginTop: 10},
  modalRow: {flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: 16},
  modalCancel: {color: colors.textDim, fontSize: 14, marginRight: 20},
  modalCreate: {backgroundColor: '#0e639c', borderRadius: 3, paddingHorizontal: 16, paddingVertical: 6},
  modalCreateText: {color: '#fff', fontSize: 14, fontWeight: '600'},
});
