import React, {useMemo, useState} from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useNavigation, useRoute, RouteProp} from '@react-navigation/native';
import {useThemeColors} from '../theme';
import {useRegistry, useRunAction} from '../core/react';
import {
  ActionInputs,
  ActionManifest,
  ActionParameterDef,
  ActionParams,
} from '../core/types';
import {localized} from '../utils/localizedString';
import {useActiveWorkspaceID} from '../workspace/react';
import {permissionForAction} from '../native/permissionForAction';
import {usePermission} from '../native/permissions';
import {RootStackParamList} from '../App';

type ActionRunRoute = RouteProp<RootStackParamList, 'ActionRun'>;

export default function ActionRunScreen(): React.JSX.Element {
  const route = useRoute<ActionRunRoute>();
  const navigation = useNavigation();
  const registry = useRegistry();
  const runAction = useRunAction();
  const {id: workspaceID} = useActiveWorkspaceID();
  const c = useThemeColors();
  const styles = makeStyles(c);

  const manifest = useMemo<ActionManifest | null>(() => {
    try {
      return registry.getManifest(route.params.actionID);
    } catch {
      return null;
    }
  }, [registry, route.params.actionID]);

  const [inputValues, setInputValues] = useState<Record<string, string>>({});
  const [paramValues, setParamValues] = useState<Record<string, string | number | boolean>>(
    () => initialParamValues(manifest),
  );
  const [outputText, setOutputText] = useState<string | null>(null);

  const requiredPerm = manifest ? permissionForAction(manifest) : null;
  // Always call the hook (rules of hooks); pass `'images'` as a benign
  // default when no permission is needed. The result is ignored in that case.
  const perm = usePermission(requiredPerm ?? 'images');

  if (!manifest) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.error}>Action not found.</Text>
      </View>
    );
  }

  const setInput = (name: string, v: string) =>
    setInputValues(prev => ({...prev, [name]: v}));
  const setParam = (name: string, v: string | number | boolean) =>
    setParamValues(prev => ({...prev, [name]: v}));

  const handleRun = async () => {
    if (requiredPerm) {
      let state = perm.state;
      if (state !== 'granted' && state !== 'unsupported') {
        state = await perm.request();
      }
      if (state === 'never_ask_again') {
        Alert.alert(
          'Permission required',
          'Codex needs access to your images to run this action. ' +
            'Open Settings → Apps → Codex → Permissions to enable it.',
        );
        return;
      }
      if (state !== 'granted' && state !== 'unsupported') {
        Alert.alert(
          'Permission denied',
          'This action needs access to your images. Try again to grant.',
        );
        return;
      }
    }
    try {
      const inputs = buildInputs(manifest, inputValues);
      const params = buildParams(manifest, paramValues);
      const outputs = await runAction.run(manifest.id, inputs, params, workspaceID ?? undefined);
      setOutputText(JSON.stringify(outputs, null, 2));
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      Alert.alert('Action failed', e.message);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{localized(manifest.displayName, manifest.id)}</Text>
      {manifest.description ? (
        <Text style={styles.description}>{localized(manifest.description)}</Text>
      ) : null}

      {manifest.inputs.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Inputs</Text>
          {manifest.inputs.map(def => (
            <View key={def.name} style={styles.field}>
              <Text style={styles.label}>
                {def.name}
                {def.required ? ' *' : ''}{' '}
                <Text style={styles.fieldType}>({def.type}{def.multiple ? '[]' : ''})</Text>
              </Text>
              <TextInput
                style={styles.input}
                value={inputValues[def.name] ?? ''}
                onChangeText={v => setInput(def.name, v)}
                placeholder={
                  def.multiple
                    ? 'comma-separated values'
                    : 'value or path to staged file'
                }
                placeholderTextColor="#8E8E93"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          ))}
        </View>
      )}

      {manifest.parameters.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Parameters</Text>
          {manifest.parameters.map(def => (
            <ParameterRow
              key={def.name}
              def={def}
              value={paramValues[def.name]}
              onChange={v => setParam(def.name, v)}
              styles={styles}
            />
          ))}
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Capabilities</Text>
        <Text style={styles.caps}>
          {manifest.capabilities.length === 0 ? 'none' : manifest.capabilities.join(', ')}
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.runButton, runAction.running && styles.runButtonDisabled]}
        onPress={handleRun}
        disabled={runAction.running}
        accessibilityRole="button">
        <Text style={styles.runText}>
          {runAction.running ? 'Running…' : 'Run'}
        </Text>
      </TouchableOpacity>

      {runAction.error && (
        <Text style={styles.error}>{runAction.error.message}</Text>
      )}

      {outputText && (
        <View style={styles.outputBox}>
          <Text style={styles.outputTitle}>Output</Text>
          <Text style={styles.outputText}>{outputText}</Text>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.doneBtn}>
            <Text style={styles.doneText}>Done</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

function ParameterRow({
  def,
  value,
  onChange,
  styles,
}: {
  def: ActionParameterDef;
  value: string | number | boolean | undefined;
  onChange: (v: string | number | boolean) => void;
  styles: ReturnType<typeof makeStyles>;
}): React.JSX.Element {
  switch (def.type) {
    case 'boolean':
      return (
        <View style={styles.field}>
          <Text style={styles.label}>{def.name}</Text>
          <Switch
            value={Boolean(value)}
            onValueChange={onChange}
          />
        </View>
      );
    case 'enum':
      return (
        <View style={styles.field}>
          <Text style={styles.label}>{def.name}</Text>
          <View style={styles.enumRow}>
            {def.values.map(v => (
              <TouchableOpacity
                key={v}
                style={[styles.enumChip, value === v && styles.enumChipActive]}
                onPress={() => onChange(v)}>
                <Text
                  style={[
                    styles.enumChipText,
                    value === v && styles.enumChipTextActive,
                  ]}>
                  {v}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      );
    case 'number':
      return (
        <View style={styles.field}>
          <Text style={styles.label}>{def.name}</Text>
          <TextInput
            style={styles.input}
            value={String(value ?? '')}
            onChangeText={v => {
              const n = Number(v);
              if (!Number.isNaN(n)) {onChange(n);}
              else if (v === '') {onChange(0);}
            }}
            keyboardType="numeric"
          />
        </View>
      );
    case 'string':
    default:
      return (
        <View style={styles.field}>
          <Text style={styles.label}>{def.name}</Text>
          <TextInput
            style={styles.input}
            value={String(value ?? '')}
            onChangeText={onChange}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
      );
  }
}

function initialParamValues(manifest: ActionManifest | null) {
  if (!manifest) {return {};}
  const out: Record<string, string | number | boolean> = {};
  for (const p of manifest.parameters) {
    if (p.default !== undefined) {out[p.name] = p.default;}
    else if (p.type === 'boolean') {out[p.name] = false;}
    else if (p.type === 'number') {out[p.name] = 0;}
    else {out[p.name] = '';}
  }
  return out;
}

function buildInputs(
  manifest: ActionManifest,
  values: Record<string, string>,
): ActionInputs {
  const out: ActionInputs = {};
  for (const def of manifest.inputs) {
    const v = values[def.name];
    if (v === undefined || v === '') {continue;}
    if (def.multiple) {
      out[def.name] = v.split(',').map(s => s.trim()).filter(Boolean);
    } else {
      out[def.name] = v;
    }
  }
  return out;
}

function buildParams(
  manifest: ActionManifest,
  values: Record<string, string | number | boolean>,
): ActionParams {
  const out: ActionParams = {};
  for (const def of manifest.parameters) {
    const v = values[def.name];
    if (v === undefined) {continue;}
    out[def.name] = v;
  }
  return out;
}

// VS Code-style styles bound to the active theme so dark/light both
// render correctly. Section dividers are 1-px hairlines; inputs sit
// on a 1-px border. The Run CTA uses the accent blue solid.
function makeStyles(c: ReturnType<typeof useThemeColors>) {
  return StyleSheet.create({
    container: {flex: 1, backgroundColor: c.paper},
    content: {padding: 16, paddingBottom: 48},
    center: {alignItems: 'center', justifyContent: 'center'},
    title: {fontSize: 18, fontWeight: '600', color: c.ink},
    description: {
      fontSize: 12,
      color: c.caption,
      marginTop: 6,
      marginBottom: 12,
      lineHeight: 18,
    },
    section: {
      marginTop: 16,
      borderTopWidth: 1,
      borderTopColor: c.hairline,
      paddingTop: 12,
    },
    sectionTitle: {
      fontSize: 11,
      fontWeight: '700',
      color: c.ink,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
      marginBottom: 12,
    },
    field: {marginBottom: 12},
    label: {fontSize: 12, fontWeight: '600', color: c.ink, marginBottom: 6},
    fieldType: {fontSize: 11, fontWeight: '400', color: c.caption, fontFamily: 'monospace'},
    input: {
      borderWidth: 1,
      borderColor: c.hairline,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 13,
      fontFamily: 'monospace',
      color: c.ink,
      backgroundColor: c.panel,
    },
    enumRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
    enumChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: c.hairline,
      backgroundColor: 'transparent',
    },
    enumChipActive: {backgroundColor: c.accent, borderColor: c.accent},
    enumChipText: {
      color: c.ink,
      fontSize: 11,
      fontWeight: '600',
      fontFamily: 'monospace',
    },
    enumChipTextActive: {color: '#FFFFFF'},
    caps: {fontSize: 12, color: c.ink, fontFamily: 'monospace'},
    runButton: {
      marginTop: 16,
      backgroundColor: c.accent,
      paddingVertical: 12,
      alignItems: 'center',
    },
    runButtonDisabled: {opacity: 0.5},
    runText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '600',
    },
    error: {color: c.danger, marginTop: 12, fontSize: 12, fontFamily: 'monospace'},
    outputBox: {
      marginTop: 16,
      backgroundColor: c.codeBg,
      padding: 12,
      borderWidth: 1,
      borderColor: c.hairline,
    },
    outputTitle: {
      color: c.codeAccent,
      fontSize: 11,
      fontWeight: '700',
      marginBottom: 8,
      fontFamily: 'monospace',
    },
    outputText: {
      color: c.codeFg,
      fontSize: 12,
      fontFamily: 'monospace',
    },
    doneBtn: {marginTop: 12, alignSelf: 'flex-end'},
    doneText: {
      color: c.accent,
      fontWeight: '600',
      fontSize: 12,
    },
  });
}
