import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {startTerminalSession} from '../terminal';
import {ITerminalSession, TerminalEvent} from '../terminal/types';
import type {TerminalFS} from '../terminal';
import {useActiveWorkspaceID, useWorkspaces, useWorkspaceStore} from '../workspace/react';
import {wiredBorder, wiredFont, wiredSpace, wiredType} from '../theme/wired';
import {Hairline, Kicker} from '../components/wired';
import {isTermuxInstalled, openTermux} from '../native/termux';

interface DisplayLine {
  id: number;
  kind: 'prompt' | 'stdout' | 'stderr' | 'system';
  text: string;
}

export default function TerminalScreen(): React.JSX.Element {
  const {id: workspaceID} = useActiveWorkspaceID();
  const workspaces = useWorkspaces();
  const active = workspaces.find(w => w.id === workspaceID);
  const store = useWorkspaceStore();
  const sessionRef = useRef<ITerminalSession | null>(null);
  const [lines, setLines] = useState<DisplayLine[]>([
    {id: 0, kind: 'system', text: 'codex terminal — type `help` to see commands'},
  ]);
  const lineIDRef = useRef(1);
  const [input, setInput] = useState('');
  const [termuxKnown, setTermuxKnown] = useState<boolean | null>(null);

  useEffect(() => {
    void isTermuxInstalled().then(setTermuxKnown);
  }, []);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<FlatList<DisplayLine>>(null);

  const append = useCallback((kind: DisplayLine['kind'], text: string) => {
    setLines(prev => {
      const next = [...prev, {id: lineIDRef.current++, kind, text}];
      // Keep buffer bounded so long sessions don't OOM the JS heap.
      return next.length > 1000 ? next.slice(-1000) : next;
    });
    requestAnimationFrame(() =>
      listRef.current?.scrollToEnd({animated: false}),
    );
  }, []);

  const ensureSession = useCallback(async (): Promise<ITerminalSession> => {
    if (sessionRef.current) {return sessionRef.current;}
    // Wire the dev session to the active workspace so `ls`, `cat`,
    // `tree`, `wc` work against real files. We don't track per-session
    // cwd state yet — `pwd` always returns the workspace root.
    const fs: TerminalFS | null = workspaceID
      ? {
          cwd: () => '',
          listAll: () =>
            store.listAllFiles(workspaceID).map(f => ({
              path: f.path,
              isDirectory: f.isDirectory,
              sizeBytes: f.sizeBytes,
            })),
          read: (path: string) => {
            try {
              return store.readFile(workspaceID, path);
            } catch {
              return null;
            }
          },
        }
      : null;
    const s = await startTerminalSession(workspaceID, fs);
    sessionRef.current = s;
    return s;
  }, [workspaceID, store]);

  // Reset session if workspace changes.
  useEffect(() => {
    return () => {
      sessionRef.current?.close().catch(() => {});
      sessionRef.current = null;
    };
  }, [workspaceID]);

  const submit = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || busy) {return;}
    append('prompt', `$ ${trimmed}`);
    setInput('');
    setBusy(true);

    try {
      const session = await ensureSession();
      await session.execute(trimmed);
      // Drain events until we see exit / parseError / unknownCommand.
      const iter = session.events()[Symbol.asyncIterator]();

      while (true) {
        const next = await iter.next();
        if (next.done) {break;}
        const evt = next.value as TerminalEvent;
        if (!handleEvent(evt, append)) {break;}
      }
    } catch (err) {
      append('stderr', `internal error: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }, [input, busy, ensureSession, append]);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Thin status strip — project name + Termux affordance.
          The terminal canvas itself stays dark (developers expect
          it). When Termux is installed we surface "Open Termux" as
          a quick-action; when it isn't, the same button bounces to
          the install page so users can opt-in to a real shell. */}
      <View style={styles.head}>
        <Text style={styles.headTitle}>
          {`terminal — ${active?.name ?? 'no project'}`}
        </Text>
        <View style={{flex: 1}} />
        {termuxKnown !== null && Platform.OS === 'android' && (
          <TouchableOpacity
            onPress={() => void openTermux()}
            style={styles.termuxBtn}
            accessibilityRole="button"
            accessibilityLabel={termuxKnown ? 'Open Termux' : 'Install Termux'}>
            <Text style={styles.termuxBtnText}>
              {termuxKnown ? 'open termux' : 'install termux'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
      <Hairline inverse />

      <FlatList
        ref={listRef}
        data={lines}
        keyExtractor={l => String(l.id)}
        contentContainerStyle={styles.bufferContent}
        renderItem={({item}) => (
          <Text style={[styles.line, lineStyle(item.kind)]}>
            {item.text || ' '}
          </Text>
        )}
      />

      <Hairline inverse />
      <View style={styles.inputRow}>
        <Text style={styles.prompt}>$</Text>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={submit}
          editable={!busy}
          placeholder={busy ? '…' : 'enter a command'}
          placeholderTextColor="#5E5E66"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          accessibilityLabel="terminal input"
        />
        <TouchableOpacity
          onPress={submit}
          style={[styles.sendBtn, busy && styles.sendBtnDisabled]}
          disabled={busy}
          accessibilityRole="button">
          <Text style={styles.sendBtnText}>RUN</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

function handleEvent(
  evt: TerminalEvent,
  append: (k: DisplayLine['kind'], text: string) => void,
): boolean {
  switch (evt.type) {
    case 'stdout':
      append('stdout', evt.text);
      return true;
    case 'stderr':
      append('stderr', evt.text);
      return true;
    case 'clear':
      // Clear is a UI signal — caller has access to setLines via append.
      // We simulate by appending a marker (the screen has its own clear).
      append('system', '— cleared —');
      return true;
    case 'parseError':
      append(
        'stderr',
        evt.position !== undefined
          ? `parse error @${evt.position}: ${evt.text}`
          : `parse error: ${evt.text}`,
      );
      return true;
    case 'unknownCommand':
      append('stderr', `command not found: ${evt.text}`);
      return true;
    case 'exit':
      // Stop reading events — pipeline complete.
      return false;
  }
}

function lineStyle(kind: DisplayLine['kind']) {
  switch (kind) {
    case 'prompt': return {color: '#9CDCFE'};
    case 'stdout': return {color: '#D4D4D4'};
    case 'stderr': return {color: '#F48771'};
    case 'system': return {color: '#7A7A85', fontStyle: 'italic' as const};
  }
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#0E0E10'},
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wiredSpace.lg,
    paddingTop: wiredSpace.md,
    paddingBottom: wiredSpace.sm,
    gap: wiredSpace.sm,
  },
  headTitle: {
    color: '#969696',
    fontSize: 12,
    fontFamily: 'monospace',
  },
  termuxBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#7AB7FF',
  },
  termuxBtnText: {
    color: '#7AB7FF',
    fontSize: 11,
    fontFamily: 'monospace',
  },
  bufferContent: {paddingHorizontal: wiredSpace.md, paddingTop: wiredSpace.sm, paddingBottom: wiredSpace.sm},
  line: {
    fontFamily: wiredFont.mono,
    fontSize: 13,
    lineHeight: 18,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wiredSpace.sm,
    paddingVertical: wiredSpace.xs + 2,
    backgroundColor: '#16161A',
  },
  prompt: {
    color: '#7AB7FF',
    fontFamily: wiredFont.mono,
    fontSize: 14,
    fontWeight: '700',
    marginHorizontal: wiredSpace.sm,
  },
  input: {
    flex: 1,
    color: '#E5E5E5',
    fontFamily: wiredFont.mono,
    fontSize: 14,
    paddingVertical: wiredSpace.xs + 2,
  },
  sendBtn: {
    paddingHorizontal: wiredSpace.md,
    paddingVertical: wiredSpace.xs + 2,
    borderWidth: wiredBorder.hard,
    borderColor: '#7AB7FF',
    marginLeft: wiredSpace.sm,
  },
  sendBtnDisabled: {borderColor: '#3E3E3E'},
  sendBtnText: {
    color: '#7AB7FF',
    fontFamily: wiredFont.mono,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
