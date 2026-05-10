import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Alert,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputSelectionChangeEventData,
  TouchableOpacity,
  View,
} from 'react-native';
import {useRoute, RouteProp, useNavigation} from '@react-navigation/native';
import {useWorkspaceStore} from '../workspace/react';
import {RegexGoParser} from '../editor/regexGoParser';
import {OutlineSymbol, SyntaxTree, emptyTree} from '../editor/types';
import {useLSPDocument} from '../editor/lspHooks';
import {useLSPClient} from '../cloud/CloudClientsContext';
import {RootStackParamList} from '../App';
import {useThemeColors} from '../theme';
import {wiredBorder, wiredFont, wiredSpace, wiredType} from '../theme/wired';
import {Hairline, HardButton, Kicker} from '../components/wired';
import {isTermuxInstalled, runInTermuxCapturing} from '../native/termux';

type EditorRoute = RouteProp<RootStackParamList, 'Editor'>;

export default function EditorScreen(): React.JSX.Element {
  const route = useRoute<EditorRoute>();
  const navigation = useNavigation();
  const store = useWorkspaceStore();
  const parser = useMemo(() => new RegexGoParser(), []);
  const c = useThemeColors();

  const [content, setContent] = useState('');
  const [originalContent, setOriginalContent] = useState('');
  const [tree, setTree] = useState<SyntaxTree>(() => emptyTree('go'));
  const [selection, setSelection] = useState<{start: number; end: number}>({
    start: 0,
    end: 0,
  });
  const inputRef = useRef<TextInput | null>(null);
  const [running, setRunning] = useState(false);
  const [runOutput, setRunOutput] = useState<{stdout: string; stderr: string; exitCode: number} | null>(null);
  const [termuxKnown, setTermuxKnown] = useState<boolean | null>(null);

  const params = route.params;

  useEffect(() => {
    void isTermuxInstalled().then(setTermuxKnown);
  }, []);

  useEffect(() => {
    if (!params) {return;}
    try {
      const text = store.readFile(params.workspaceID, params.filePath);
      setContent(text);
      setOriginalContent(text);
    } catch (e) {
      Alert.alert('Cannot open file', (e as Error).message);
    }
  }, [params, store]);

  useEffect(() => {
    let cancelled = false;
    parser.parse(content).then(t => {
      if (!cancelled) {setTree(t);}
    });
    return () => {
      cancelled = true;
    };
  }, [content, parser]);

  const dirty = content !== originalContent;

  const lspClient = useLSPClient();
  const lspURI = params
    ? `codex://workspace/${params.workspaceID}/${params.filePath}`
    : '';
  const lsp = useLSPDocument(lspClient, {
    uri: lspURI || 'codex://nofile',
    text: content,
    workspaceID: params?.workspaceID ?? 'unknown',
  });

  const save = useCallback(async () => {
    if (!params) {return;}
    try {
      await store.writeFile({
        workspaceID: params.workspaceID,
        path: params.filePath,
        content,
      });
      setOriginalContent(content);
    } catch (e) {
      Alert.alert('Save failed', (e as Error).message);
    }
  }, [content, params, store]);

  const jumpToSymbol = useCallback((sym: OutlineSymbol) => {
    const offset = clampOffset(sym.range.start, content.length);
    setSelection({start: offset, end: offset});
    inputRef.current?.focus();
  }, [content.length]);

  /**
   * Stage the current file into Termux's home (`~/codex/<file>`) and
   * run it. We `cat > … <<HEREDOC` rather than try to write through
   * the SAF/intent boundary because Termux's home is sandboxed and
   * the heredoc-via-bash trick is the simplest way to ship a string
   * across the IPC line.
   *
   * The command runs `go run` for `.go` files; `bash` for `.sh`;
   * everything else gets `cat` so the user at least sees what was
   * staged.
   */
  const runInTermux = useCallback(async () => {
    if (!params) return;
    if (running) return;
    if (!termuxKnown) {
      Alert.alert(
        'Termux required',
        'Install Termux from F-Droid (it is no longer on Play). The Terminal tab has a one-tap install link.',
      );
      return;
    }

    const ext = params.filePath.toLowerCase().split('.').pop() ?? '';
    const stagedName = params.filePath.replace(/\//g, '_');
    const heredocTag = `CODEX_${Date.now()}`;
    // Choose the runner. Defensive: anything not in our table just
    // dumps the file so the user sees what landed.
    const runner =
      ext === 'go'
        ? `go run "$HOME/codex/${stagedName}"`
        : ext === 'sh'
          ? `bash "$HOME/codex/${stagedName}"`
          : `cat "$HOME/codex/${stagedName}"`;

    // Heredoc-encoded staging. Termux's RUN_COMMAND_PATH expects an
    // absolute binary, so we go via /data/data/com.termux/files/usr/
    // bin/bash with `-c` and the inline script.
    const script =
      `mkdir -p "$HOME/codex"\n` +
      `cat > "$HOME/codex/${stagedName}" <<'${heredocTag}'\n` +
      `${content}\n` +
      `${heredocTag}\n` +
      `${runner}\n`;

    setRunning(true);
    setRunOutput(null);
    try {
      const result = await runInTermuxCapturing(
        '/data/data/com.termux/files/usr/bin/bash',
        ['-c', script],
        {workdir: '/data/data/com.termux/files/home/codex'},
      );
      setRunOutput({
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
      });
    } catch (err) {
      setRunOutput({
        stdout: '',
        stderr:
          (err as Error).message +
          '\n\nFix: open Termux → settings → enable "Allow external apps"\n' +
          '(or run `echo "allow-external-apps=true" >> ~/.termux/termux.properties && termux-reload-settings`).',
        exitCode: -1,
      });
    } finally {
      setRunning(false);
    }
  }, [params, content, running, termuxKnown]);

  // Empty state: no file picked. Common when the user lands here via
  // the bottom tab without first opening a file from a project.
  if (!params) {
    return (
      <View style={[styles.container, {backgroundColor: c.paper}]}>
        <View style={styles.emptyHead}>
          <Text style={[styles.emptyTitle, {color: c.ink}]}>No file open</Text>
          <Text style={[styles.emptyBody, {color: c.caption}]}>
            Open a project from the Projects tab and tap a file to start.
          </Text>
        </View>
        <Hairline />
        <View style={styles.actionsRow}>
          <HardButton
            label="Open projects"
            variant="filled"
            onPress={() => navigation.navigate('Projects' as never)}
            style={{flex: 1}}
          />
          <HardButton
            label="Terminal"
            onPress={() => navigation.navigate('Terminal' as never)}
            style={{flex: 1}}
          />
        </View>
      </View>
    );
  }

  const language = inferLanguage(params.filePath);
  const totalDiags = tree.diagnostics.length + lsp.diagnostics.length;

  return (
    <View style={[styles.container, {backgroundColor: c.paper}]}>
      {/* Toolbar — paper background, mono path, Terminal + Save buttons. */}
      <View style={styles.toolbar}>
        <View style={styles.toolbarLeft}>
          <Kicker text={`${language} · ${dirty ? 'modified' : 'saved'}`}
                  tone={dirty ? 'accent' : 'muted'} />
          <Text
            style={[
              styles.fileName,
              {color: c.ink, fontFamily: wiredFont.mono},
            ]}
            numberOfLines={1}>
            {params.filePath}
          </Text>
        </View>
        <HardButton
          label="Term"
          compact
          accessibilityLabel="Open Terminal"
          onPress={() => navigation.navigate('TerminalDetail' as never)}
        />
        <HardButton
          label={running ? 'Running…' : 'Run'}
          tone="accent"
          variant="filled"
          compact
          disabled={running || !termuxKnown}
          onPress={runInTermux}
          accessibilityLabel="Run in Termux"
        />
        <HardButton
          label={dirty ? 'Save' : 'Saved'}
          tone={dirty ? 'accent' : 'ink'}
          variant={dirty ? 'outline' : 'outline'}
          compact
          disabled={!dirty}
          onPress={save}
        />
      </View>
      <Hairline />

      {/* Editor + outline. The TextInput uses the dark `codeBg` because
          a developer expects code on a dark canvas regardless of the
          surrounding theme — this is the one place where WIRED's
          paper-only rule yields. */}
      <View style={styles.body}>
        <ScrollView style={[styles.editorWrap, {backgroundColor: c.codeBg}]}>
          <TextInput
            ref={inputRef}
            style={[
              styles.editor,
              {color: c.codeFg, fontFamily: wiredFont.mono},
            ]}
            multiline
            value={content}
            onChangeText={setContent}
            selection={selection}
            onSelectionChange={(
              e: NativeSyntheticEvent<TextInputSelectionChangeEventData>,
            ) => setSelection(e.nativeEvent.selection)}
            placeholder="// Start typing Go…"
            placeholderTextColor={c.disabled}
            textAlignVertical="top"
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
          />
        </ScrollView>

        <View style={[styles.outline, {backgroundColor: c.panel, borderLeftColor: c.hairline}]}>
          <View style={styles.outlineHead}>
            <Kicker text={`Outline · ${tree.outline.length}`} tone="muted" />
          </View>
          <Hairline />
          <ScrollView>
            {tree.outline.length === 0 ? (
              <Text style={[styles.outlineEmpty, {color: c.caption}]}>—</Text>
            ) : (
              tree.outline.map((sym, i) => (
                <TouchableOpacity
                  key={`${sym.name}-${i}`}
                  onPress={() => jumpToSymbol(sym)}
                  style={styles.outlineRow}>
                  <Text style={[styles.outlineKind, {color: c.accent}]}>
                    {kindIcon(sym.kind)}
                  </Text>
                  <Text
                    style={[
                      styles.outlineName,
                      {color: c.ink, fontFamily: wiredFont.mono},
                    ]}
                    numberOfLines={1}>
                    {sym.name}
                  </Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>
      </View>

      {/* Run output panel — only visible after a Run. Positioned
          above the status bar so it pushes the editor up without
          covering it. Includes a close button that wipes the state. */}
      {runOutput && (
        <View
          style={[
            styles.outputPanel,
            {backgroundColor: c.codeBg, borderTopColor: c.hairline},
          ]}>
          <View style={styles.outputHead}>
            <Text style={[styles.outputHeadText, {color: c.codeAccent}]}>
              {`output  ·  exit ${runOutput.exitCode}`}
            </Text>
            <View style={{flex: 1}} />
            <TouchableOpacity
              onPress={() => setRunOutput(null)}
              accessibilityRole="button"
              accessibilityLabel="Close output">
              <Text style={[styles.outputClose, {color: c.caption}]}>×</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.outputBody} contentContainerStyle={{padding: 8}}>
            {runOutput.stdout ? (
              <Text style={[styles.outputText, {color: c.codeFg}]}>
                {runOutput.stdout}
              </Text>
            ) : null}
            {runOutput.stderr ? (
              <Text style={[styles.outputText, {color: c.danger, marginTop: 6}]}>
                {runOutput.stderr}
              </Text>
            ) : null}
            {!runOutput.stdout && !runOutput.stderr && (
              <Text style={[styles.outputText, {color: c.caption}]}>
                (no output)
              </Text>
            )}
          </ScrollView>
        </View>
      )}

      {/* VS Code-style status bar at the very bottom: solid blue
          (`statusBar.background` = #007ACC) with white mono text,
          space-separated segments. Always visible while a file is
          open. */}
      <View style={[styles.statusBar, {backgroundColor: c.accent}]}>
        <Text style={styles.statusText}>{language}</Text>
        <Text style={styles.statusText}>{dirty ? 'modified' : 'saved'}</Text>
        <Text style={styles.statusText}>{`${tree.outline.length} symbols`}</Text>
        <Text style={styles.statusText}>
          {`${totalDiags} ${totalDiags === 1 ? 'problem' : 'problems'}`}
        </Text>
        {lsp.state !== 'disabled' && (
          <Text style={styles.statusText}>{`lsp: ${lsp.state}`}</Text>
        )}
        <View style={{flex: 1}} />
        <Text style={styles.statusText}>UTF-8</Text>
      </View>
    </View>
  );
}

/**
 * Clamps an offset to the valid `[0, length]` range. Symbol offsets
 * come from the parser, which may have run before the user edited the
 * buffer. Without clamping, RN logs "selection out of range".
 */
export function clampOffset(offset: number, length: number): number {
  if (!Number.isFinite(offset) || offset < 0) {return 0;}
  if (offset > length) {return length;}
  return Math.floor(offset);
}

function inferLanguage(path: string): string {
  const ext = path.toLowerCase().split('.').pop() ?? '';
  switch (ext) {
    case 'go': return 'GO';
    case 'ts': case 'tsx': return 'TS';
    case 'js': case 'jsx': return 'JS';
    case 'py': return 'PY';
    case 'rs': return 'RS';
    case 'json': return 'JSON';
    case 'md': return 'MD';
    default: return ext.toUpperCase() || 'TXT';
  }
}

function kindIcon(kind: OutlineSymbol['kind']): string {
  switch (kind) {
    case 'package':       return 'pkg';
    case 'function':      return 'fn';
    case 'method':        return 'mth';
    case 'typeStruct':    return 'st';
    case 'typeInterface': return 'iface';
    case 'typeAlias':     return 'tp';
    case 'constant':      return 'c';
    case 'variable':      return 'v';
  }
}

const styles = StyleSheet.create({
  container: {flex: 1},
  emptyHead: {
    paddingHorizontal: wiredSpace.lg,
    paddingTop: wiredSpace.xl,
    paddingBottom: wiredSpace.lg,
  },
  emptyTitle: {...wiredType.displayMid, marginTop: wiredSpace.sm},
  emptyBody: {fontSize: 13, marginTop: wiredSpace.sm, lineHeight: 20},
  actionsRow: {
    flexDirection: 'row',
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.lg,
    gap: wiredSpace.sm,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.sm,
    gap: wiredSpace.sm,
  },
  toolbarLeft: {flex: 1, justifyContent: 'center'},
  fileName: {...wiredType.code, marginTop: 2},
  iconBtn: {
    width: 38,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: wiredBorder.hard,
  },
  iconBtnLabel: {fontWeight: '700', fontSize: 13, letterSpacing: 0.5},
  body: {flex: 1, flexDirection: 'row'},
  editorWrap: {flex: 2.2},
  editor: {
    flex: 1,
    minHeight: '100%',
    fontSize: 13,
    padding: wiredSpace.md,
  },
  outline: {
    flex: 1,
    borderLeftWidth: wiredBorder.hairline,
  },
  outlineHead: {paddingHorizontal: wiredSpace.md, paddingVertical: wiredSpace.sm},
  outlineEmpty: {
    paddingHorizontal: wiredSpace.md,
    paddingTop: wiredSpace.sm,
    fontSize: 13,
  },
  outlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wiredSpace.md,
    paddingVertical: wiredSpace.xs + 2,
    gap: wiredSpace.sm,
  },
  outlineKind: {
    width: 36,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  outlineName: {fontSize: 13, flex: 1},
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wiredSpace.md,
    paddingVertical: 4,
    gap: wiredSpace.md,
    minHeight: 22,
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: wiredFont.mono,
  },
  outputPanel: {
    maxHeight: 200,
    borderTopWidth: 1,
  },
  outputHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wiredSpace.md,
    paddingVertical: 6,
  },
  outputHeadText: {
    fontSize: 11,
    fontFamily: wiredFont.mono,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  outputClose: {
    fontSize: 22,
    paddingHorizontal: 8,
    lineHeight: 22,
  },
  outputBody: {
    flexGrow: 0,
  },
  outputText: {
    fontFamily: wiredFont.mono,
    fontSize: 12,
    lineHeight: 18,
  },
});
