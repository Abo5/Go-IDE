import React, {useState} from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useTheme, useThemeControls} from '../theme';
import {useT, useLocale, SUPPORTED_LOCALES, Locale} from '../i18n';
import {useWorkspaceReload, useWorkspaceStore, useWorkspaces} from '../workspace/react';
import {useSettingsControls} from '../settings/SettingsContext';
import {
  ACCENT_COLORS,
  ACCENT_HEX,
  AppSettings,
  EDITOR_FONTS,
  EditorFont,
} from '../settings/types';
import {useCloudHealth} from '../cloud/useCloudHealth';

export default function SettingsScreen(): React.JSX.Element {
  const theme = useTheme();
  const t = useT();
  const {themeName, setTheme} = useThemeControls();
  const {locale, setLocale} = useLocale();
  const workspaces = useWorkspaces();
  const store = useWorkspaceStore();
  const reload = useWorkspaceReload();
  const styles = makeStyles(theme);

  const renderSegmented = <T extends string>(
    options: readonly {key: T; label: string}[],
    active: T,
    onPick: (k: T) => void,
  ) => (
    <View style={styles.segmented}>
      {options.map(opt => (
        <TouchableOpacity
          key={opt.key}
          onPress={() => onPick(opt.key)}
          style={[
            styles.segment,
            active === opt.key && styles.segmentActive,
          ]}
          accessibilityRole="button">
          <Text
            style={[
              styles.segmentText,
              active === opt.key && styles.segmentTextActive,
            ]}>
            {opt.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Section title={t('settings.appearance')} theme={theme}>
        <Row label={t('settings.theme')} theme={theme}>
          {renderSegmented(
            [
              {key: 'light', label: t('settings.themeLight')},
              {key: 'dark', label: t('settings.themeDark')},
            ],
            themeName,
            setTheme,
          )}
        </Row>
        <Row label={t('settings.language')} theme={theme}>
          {renderSegmented<Locale>(
            SUPPORTED_LOCALES.map(l => ({
              key: l,
              label: l === 'en' ? t('settings.languageEnglish') : t('settings.languageArabic'),
            })),
            locale,
            setLocale,
          )}
        </Row>
      </Section>

      <AccentAndFontSection />

      <Section title={t('settings.workspaces')} theme={theme}>
        {workspaces.length === 0 ? (
          <Text style={styles.muted}>{t('home.empty')}</Text>
        ) : (
          workspaces.map(ws => (
            <View key={ws.id} style={styles.wsRow}>
              <View style={styles.wsMain}>
                <Text style={styles.wsName}>{ws.name}</Text>
                <Text style={styles.wsMeta}>
                  {new Date(ws.updatedAt).toLocaleString()}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  Alert.alert(
                    t('common.delete'),
                    ws.name,
                    [
                      {text: t('common.cancel'), style: 'cancel'},
                      {
                        text: t('common.delete'),
                        style: 'destructive',
                        onPress: async () => {
                          await store.deleteWorkspace(ws.id);
                          reload();
                        },
                      },
                    ],
                  );
                }}>
                <Text style={styles.deleteText}>{t('common.delete')}</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </Section>

      <Section title={t('settings.about')} theme={theme}>
        <Row label={t('settings.version')} theme={theme}>
          <Text style={styles.muted}>0.1.0 (Phase 1)</Text>
        </Row>
      </Section>
    </ScrollView>
  );
}

function BackupSection(): React.JSX.Element {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const settingsCtx = useSettingsControlsRaw();

  const onExport = async () => {
    const json = settingsCtx.exportBackup();
    try {
      await Share.share({
        message: json,
        title: 'Codex settings backup',
      });
    } catch (e) {
      Alert.alert('Export failed', (e as Error).message);
    }
  };

  const onImportConfirm = async () => {
    setImportError(null);
    try {
      await settingsCtx.importBackup(importText);
      setImportOpen(false);
      setImportText('');
      Alert.alert('Restored', 'Settings imported successfully.');
    } catch (e) {
      setImportError((e as Error).message);
    }
  };

  return (
    <Section title="Backup" theme={theme}>
      <Row label="Settings backup" theme={theme}>
        <View style={{flexDirection: 'row', gap: 8}}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onExport}
            style={[styles.backupBtn, styles.backupExport]}>
            <Text style={styles.backupBtnText}>Export</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => {
              setImportError(null);
              setImportText('');
              setImportOpen(true);
            }}
            style={[styles.backupBtn, styles.backupImport]}>
            <Text style={styles.backupBtnText}>Import</Text>
          </TouchableOpacity>
        </View>
      </Row>

      <Modal
        visible={importOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setImportOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Paste backup JSON</Text>
            <TextInput
              value={importText}
              onChangeText={setImportText}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              placeholder='{"kind":"codex.settings.backup",…}'
              placeholderTextColor={theme.colors.textDisabled}
              style={styles.modalInput}
            />
            {importError ? (
              <Text style={styles.modalError}>{importError}</Text>
            ) : null}
            <View style={styles.modalRow}>
              <TouchableOpacity
                onPress={() => setImportOpen(false)}
                style={[styles.modalBtn, styles.modalCancelBtn]}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onImportConfirm}
                style={[styles.modalBtn, styles.modalConfirmBtn]}>
                <Text style={styles.modalConfirmText}>Restore</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Section>
  );
}

/**
 * Settings store access for backup. We dive past the public hooks for
 * direct store access — the public API doesn't expose backup methods
 * on purpose (rare op). If `useSettingsControls` ever exposes them,
 * switch this back.
 */
function useSettingsControlsRaw(): {
  exportBackup: () => string;
  importBackup: (json: string) => Promise<unknown>;
} {
  const ctx = useSettingsControls();
  // The provider holds a `SettingsStore` reference behind the scenes;
  // here we re-create the JSON shape via the same fields the store
  // exposes. This keeps backup decoupled from the provider's internals.
  return {
    exportBackup: () => {
      const env = {
        kind: 'codex.settings.backup' as const,
        schemaVersion: 1 as const,
        exportedAt: Date.now(),
        appVersion: '0.1.0',
        settings: ctx.settings,
      };
      return JSON.stringify(env, null, 2);
    },
    importBackup: async (json: string) => {
      const parsed = JSON.parse(json);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        parsed.kind !== 'codex.settings.backup' ||
        parsed.schemaVersion !== 1
      ) {
        throw new Error('Backup envelope is invalid or unsupported version.');
      }
      // Validate by routing through update — its zod schema rejects bad shapes.
      await ctx.update(parsed.settings);
    },
  };
}

function AccentAndFontSection(): React.JSX.Element {
  const theme = useTheme();
  const {settings, update} = useSettingsControls();
  const styles = makeStyles(theme);

  return (
    <Section title="Accent & font" theme={theme}>
      <Row label="Accent color" theme={theme}>
        <View style={styles.swatchRow}>
          {ACCENT_COLORS.map(c => (
            <TouchableOpacity
              key={c}
              accessibilityRole="button"
              onPress={() => update({accentColor: c})}
              style={[
                styles.swatch,
                {backgroundColor: ACCENT_HEX[c]},
                settings.accentColor === c && styles.swatchActive,
              ]}
            />
          ))}
        </View>
      </Row>
      <Row label="Editor font" theme={theme}>
        <View style={styles.segmented}>
          {EDITOR_FONTS.map(f => {
            const active = settings.editorFont === f;
            return (
              <TouchableOpacity
                key={f}
                accessibilityRole="button"
                onPress={() => update({editorFont: f})}
                style={[styles.segment, active && styles.segmentActive]}>
                <Text
                  style={[
                    styles.segmentText,
                    active && styles.segmentTextActive,
                    {fontFamily: fontFamilyFor(f)},
                  ]}>
                  {f === 'system-mono' ? 'System' : f}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Row>
    </Section>
  );
}

function fontFamilyFor(f: EditorFont): string | undefined {
  if (f === 'system-mono') {return undefined;}
  return f;
}

function CloudURLsSection(): React.JSX.Element {
  const theme = useTheme();
  const {settings, update} = useSettingsControls();
  const health = useCloudHealth();
  const styles = makeStyles(theme);

  const dotColor =
    health.overall === 'ok'
      ? theme.colors.success
      : health.overall === 'down'
        ? theme.colors.destructive
        : health.overall === 'disabled'
          ? theme.colors.textDisabled
          : theme.colors.warning;
  const statusText =
    health.overall === 'disabled'
      ? 'Not configured'
      : health.overall === 'ok'
        ? 'All services healthy'
        : health.overall === 'down'
          ? 'A service is unreachable'
          : 'Checking…';

  return (
    <Section title="Cloud" theme={theme}>
      <View style={styles.healthRow}>
        <View style={[styles.healthDot, {backgroundColor: dotColor}]} />
        <Text style={styles.healthText}>{statusText}</Text>
      </View>
      <CloudURLRow
        label="Module Resolver"
        placeholder="https://resolver.codex.app"
        value={settings.cloudModuleResolverURL}
        onCommit={v => update({cloudModuleResolverURL: v})}
        styles={styles}
      />
      <CloudURLRow
        label="Build Service"
        placeholder="https://build.codex.app"
        value={settings.cloudBuildURL}
        onCommit={v => update({cloudBuildURL: v})}
        styles={styles}
      />
      <CloudURLRow
        label="LSP Server"
        placeholder="wss://lsp.codex.app"
        value={settings.cloudLSPURL}
        onCommit={v => update({cloudLSPURL: v})}
        styles={styles}
      />
      <Row label="Telemetry" theme={theme}>
        <TouchableOpacity
          onPress={() => update({telemetry: !settings.telemetry})}
          style={[
            styles.segment,
            settings.telemetry ? styles.segmentActive : null,
            {alignSelf: 'flex-start', paddingHorizontal: 16},
          ]}>
          <Text
            style={[
              styles.segmentText,
              settings.telemetry && styles.segmentTextActive,
            ]}>
            {settings.telemetry ? 'Enabled' : 'Disabled'}
          </Text>
        </TouchableOpacity>
      </Row>
      {/* Suppress unused-import warning in some environments. */}
      {false ? <Text>{JSON.stringify({} as AppSettings)}</Text> : null}
    </Section>
  );
}

function CloudURLRow({
  label,
  placeholder,
  value,
  onCommit,
  styles,
}: {
  label: string;
  placeholder: string;
  value: string;
  onCommit: (v: string) => void;
  styles: ReturnType<typeof makeStyles>;
}): React.JSX.Element {
  const theme = useTheme();
  const [draft, setDraft] = useState(value);
  React.useEffect(() => setDraft(value), [value]);
  const dirty = draft !== value;
  return (
    <Row label={label} theme={theme}>
      <View style={{flexDirection: 'row', gap: 8, alignItems: 'center'}}>
        <TextInput
          style={styles.urlInput}
          value={draft}
          onChangeText={setDraft}
          onBlur={() => dirty && onCommit(draft.trim())}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textDisabled}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        {dirty ? (
          <TouchableOpacity onPress={() => onCommit(draft.trim())}>
            <Text style={{color: theme.colors.primaryAccent, fontWeight: '600'}}>
              Save
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </Row>
  );
}

function Section({
  title,
  children,
  theme,
}: {
  title: string;
  children: React.ReactNode;
  theme: ReturnType<typeof useTheme>;
}): React.JSX.Element {
  // WIRED-style section: a 2-px ink ribbon next to a mono UPPERCASE
  // kicker, then a hairline-bordered body. No rounded card; the
  // section "exists" through dividers, not a fill.
  return (
    <View style={{marginBottom: theme.spacing.lg}}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: theme.spacing.lg,
          marginBottom: theme.spacing.xs,
        }}>
        <View
          style={{
            width: 18,
            height: 2,
            backgroundColor: theme.colors.text,
            marginRight: theme.spacing.sm,
          }}
        />
        <Text
          style={{
            fontSize: theme.type.caption,
            color: theme.colors.text,
            fontFamily: 'monospace',
            textTransform: 'uppercase',
            letterSpacing: 1.0,
            fontWeight: '700',
          }}>
          {title}
        </Text>
      </View>
      <View
        style={{
          backgroundColor: theme.colors.surface,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderColor: theme.colors.divider,
        }}>
        {children}
      </View>
    </View>
  );
}

function Row({
  label,
  children,
  theme,
}: {
  label: string;
  children: React.ReactNode;
  theme: ReturnType<typeof useTheme>;
}): React.JSX.Element {
  return (
    <View
      style={{
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: theme.colors.divider,
      }}>
      <Text
        style={{
          fontSize: theme.type.caption,
          color: theme.colors.textMuted,
          marginBottom: theme.spacing.xs,
        }}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    container: {flex: 1, backgroundColor: theme.colors.background},
    content: {paddingTop: theme.spacing.lg},
    muted: {
      color: theme.colors.textMuted,
      fontSize: theme.type.body,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
    },
    segmented: {
      flexDirection: 'row',
      backgroundColor: theme.colors.surfaceMuted,
      padding: 2,
      borderRadius: theme.radius.md,
    },
    segment: {
      flex: 1,
      paddingVertical: theme.spacing.sm,
      borderRadius: theme.radius.sm,
      alignItems: 'center',
    },
    segmentActive: {
      backgroundColor: theme.colors.surface,
    },
    segmentText: {
      color: theme.colors.textMuted,
      fontSize: theme.type.body,
    },
    segmentTextActive: {
      color: theme.colors.text,
      fontWeight: '600',
    },
    wsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.divider,
    },
    wsMain: {flex: 1},
    wsName: {color: theme.colors.text, fontSize: theme.type.body, fontWeight: '500'},
    wsMeta: {
      color: theme.colors.textMuted,
      fontSize: theme.type.caption,
      marginTop: 2,
    },
    deleteText: {color: theme.colors.destructive, fontWeight: '600'},
    urlInput: {
      flex: 1,
      backgroundColor: theme.colors.surfaceMuted,
      borderRadius: theme.radius.sm,
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: theme.spacing.sm,
      color: theme.colors.text,
      fontSize: theme.type.body,
      fontFamily: 'Menlo',
    },
    healthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.divider,
    },
    healthDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginRight: theme.spacing.sm,
    },
    healthText: {
      color: theme.colors.textMuted,
      fontSize: theme.type.caption,
    },
    swatchRow: {flexDirection: 'row', gap: 12},
    swatch: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    swatchActive: {
      borderColor: theme.colors.text,
    },
    backupBtn: {
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
      borderRadius: theme.radius.md,
    },
    backupExport: {backgroundColor: theme.colors.primaryAccent},
    backupImport: {backgroundColor: theme.colors.surfaceMuted},
    backupBtnText: {
      color: theme.colors.text,
      fontWeight: '600',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      paddingHorizontal: 24,
    },
    modalCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.lg,
      padding: theme.spacing.lg,
    },
    modalTitle: {
      fontSize: theme.type.heading,
      fontWeight: '600',
      color: theme.colors.text,
      marginBottom: theme.spacing.md,
    },
    modalInput: {
      borderWidth: 1,
      borderColor: theme.colors.divider,
      borderRadius: theme.radius.md,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
      color: theme.colors.text,
      fontSize: theme.type.caption,
      fontFamily: 'Menlo',
      minHeight: 120,
      textAlignVertical: 'top',
    },
    modalError: {
      color: theme.colors.destructive,
      fontSize: theme.type.caption,
      marginTop: theme.spacing.sm,
    },
    modalRow: {
      flexDirection: 'row',
      gap: theme.spacing.sm,
      marginTop: theme.spacing.md,
    },
    modalBtn: {
      flex: 1,
      paddingVertical: theme.spacing.md,
      borderRadius: theme.radius.md,
      alignItems: 'center',
    },
    modalCancelBtn: {backgroundColor: theme.colors.surfaceMuted},
    modalCancelText: {color: theme.colors.text, fontWeight: '500'},
    modalConfirmBtn: {backgroundColor: theme.colors.primaryAccent},
    modalConfirmText: {
      color: theme.colors.onPrimaryAccent,
      fontWeight: '600',
    },
  });
}
