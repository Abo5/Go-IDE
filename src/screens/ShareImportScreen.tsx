import React, {useEffect, useState} from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {RouteProp, useNavigation, useRoute} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {ActionPickerSheet} from '../components/ActionPickerSheet';
import {ActionManifest, FilePointer} from '../core/types';
import {useSharedFileResolver} from '../share/SharedFilesContext';
import {RootStackParamList} from '../App';
import {useThemeColors} from '../theme';
import {wiredBorder, wiredFont, wiredSpace, wiredType} from '../theme/wired';
import {Hairline, HardButton, Kicker} from '../components/wired';

type ShareRoute = RouteProp<RootStackParamList, 'ShareImport'>;
type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * Lands here from a `codex://share?token=…` deep-link or directly via
 * the Share intent. WIRED look — paper canvas, mono file metadata,
 * 1-px hairline rows for staged files, hard-edged "Choose action"
 * CTA.
 */
export default function ShareImportScreen(): React.JSX.Element {
  const route = useRoute<ShareRoute>();
  const navigation = useNavigation<Nav>();
  const resolver = useSharedFileResolver();
  const c = useThemeColors();

  const [files, setFiles] = useState<readonly FilePointer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    const token = route.params?.token;
    if (!token) {
      setError('Missing share token.');
      return;
    }
    resolver
      .resolve(token)
      .then(t => {
        if (!t) {
          setError(`Unknown share token "${token}".`);
        } else {
          setFiles(t.files);
          setPickerOpen(true);
        }
      })
      .catch(e => setError((e as Error).message));
  }, [resolver, route.params?.token]);

  const onPick = (manifest: ActionManifest) => {
    setPickerOpen(false);
    // Hand off to ActionRun. The form lets the user confirm/edit before
    // executing — no auto-run for safety.
    navigation.replace('ActionRun', {actionID: manifest.id});
  };

  if (error) {
    return (
      <View style={[styles.container, styles.center, {backgroundColor: c.paper}]}>
        <Kicker text="Import failed" tone="muted" />
        <Text style={[styles.error, {color: c.danger, fontFamily: wiredFont.mono}]}>
          {error}
        </Text>
        <HardButton label="Go back" onPress={() => navigation.goBack()} />
      </View>
    );
  }

  return (
    <View style={[styles.container, {backgroundColor: c.paper}]}>
      <View style={styles.head}>
        <Text style={[styles.title, {color: c.ink}]}>Import</Text>
        <Text style={[styles.subtitle, {color: c.caption}]}>
          Run an action on the shared file.
        </Text>
      </View>
      <Hairline />

      <ScrollView contentContainerStyle={styles.body}>
        {files === null ? (
          <Kicker text="Loading…" tone="muted" />
        ) : (
          <>
            <Kicker
              text={`${files.length} file${files.length === 1 ? '' : 's'} staged`}
              tone="muted"
            />
            <View style={{marginTop: wiredSpace.sm}}>
              {files.map((f, i) => (
                <View key={f.id}>
                  {i > 0 && <Hairline />}
                  <View style={styles.fileRow}>
                    <Text
                      style={[
                        styles.fileName,
                        {color: c.ink, fontFamily: wiredFont.mono},
                      ]}
                      numberOfLines={1}>
                      {f.displayName}
                    </Text>
                    <Text
                      style={[
                        styles.fileMeta,
                        {color: c.caption, fontFamily: wiredFont.mono},
                      ]}>
                      {f.mime.toUpperCase()} · {f.sizeBytes}B
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            <View style={{marginTop: wiredSpace.lg, gap: wiredSpace.sm}}>
              <HardButton
                label="Choose action"
                variant="filled"
                tone="accent"
                onPress={() => setPickerOpen(true)}
              />
              <HardButton
                label="Cancel"
                onPress={() => navigation.goBack()}
              />
            </View>
          </>
        )}
      </ScrollView>

      <ActionPickerSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={onPick}
        mime={files?.[0]?.mime}
        title="Run on shared file"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1},
  center: {alignItems: 'center', justifyContent: 'center', gap: wiredSpace.md},
  head: {
    paddingHorizontal: wiredSpace.lg,
    paddingTop: wiredSpace.lg,
    paddingBottom: wiredSpace.md,
  },
  title: {...wiredType.displayMid},
  subtitle: {fontSize: 12, marginTop: 2},
  body: {padding: wiredSpace.lg},
  fileRow: {
    paddingVertical: wiredSpace.md,
  },
  fileName: {fontSize: 14, fontWeight: '500'},
  fileMeta: {...wiredType.meta, marginTop: 2, textTransform: 'uppercase'},
  error: {marginVertical: wiredSpace.sm, fontSize: 13},
});
