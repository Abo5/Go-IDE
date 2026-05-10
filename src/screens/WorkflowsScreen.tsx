import React, {useCallback, useState} from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useT} from '../i18n';
import {useRegistry, useWorkflows} from '../core/react';
import {WorkflowEngine} from '../core/workflowEngine';
import {useActiveWorkspaceID} from '../workspace/react';
import {WorkflowDefinition} from '../core/types';
import {useThemeColors} from '../theme';
import {wiredBorder, wiredFont, wiredSpace, wiredType} from '../theme/wired';
import {Hairline, Kicker} from '../components/wired';

/**
 * "Pipelines" screen (formerly Workflows). Each registered workflow
 * is a row with a mono UPPERCASE title, step/version kicker, and a
 * Run / Running text affordance on the right. WIRED look — no card
 * fill, hairline-separated rows.
 */
export default function WorkflowsScreen(): React.JSX.Element {
  const t = useT();
  const c = useThemeColors();
  const registry = useRegistry();
  const workflows = useWorkflows();
  const {id: workspaceID} = useActiveWorkspaceID();
  const [running, setRunning] = useState<string | null>(null);

  const run = useCallback(
    async (wf: WorkflowDefinition) => {
      setRunning(wf.id);
      try {
        const engine = new WorkflowEngine(registry);
        const result = await engine.run(wf, {
          workspaceID: workspaceID ?? null,
        });
        Alert.alert(
          t('workflows.complete', 'Pipeline complete'),
          `${wf.displayName}\n\n${JSON.stringify(result.finalOutputs, null, 2)}`,
        );
      } catch (err) {
        Alert.alert(
          t('workflows.failed', 'Pipeline failed'),
          (err as Error).message,
        );
      } finally {
        setRunning(null);
      }
    },
    [registry, workspaceID, t],
  );

  return (
    <View style={[styles.container, {backgroundColor: c.paper}]}>
      <View style={styles.head}>
        <Text style={[styles.title, {color: c.ink}]}>Pipelines</Text>
        <Text style={[styles.subtitle, {color: c.caption}]}>
          {t('workflows.subtitle', 'Run a saved chain of actions.')}
        </Text>
      </View>
      <Hairline />

      <FlatList
        data={workflows}
        keyExtractor={w => w.id}
        ItemSeparatorComponent={() => <Hairline />}
        renderItem={({item}) => {
          const isRunning = running === item.id;
          return (
            <TouchableOpacity
              style={styles.row}
              onPress={() => run(item)}
              disabled={isRunning}
              accessibilityRole="button"
              accessibilityLabel={item.displayName}
              accessibilityState={{disabled: isRunning}}>
              <View style={styles.body}>
                <Text
                  style={[
                    styles.titleRow,
                    {color: c.ink},
                  ]}>
                  {item.displayName}
                </Text>
                <Text
                  style={[
                    styles.meta,
                    {color: c.caption, fontFamily: wiredFont.mono},
                  ]}>
                  {item.steps.length} STEP{item.steps.length === 1 ? '' : 'S'} ·
                  {' '}V{item.version}
                </Text>
              </View>
              <Text
                style={[
                  styles.runText,
                  {
                    color: isRunning ? c.caption : c.accent,
                    fontFamily: wiredFont.mono,
                  },
                ]}>
                {isRunning
                  ? t('common.running', 'RUNNING…')
                  : `${t('common.run', 'RUN')} →`}
              </Text>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Kicker text="No pipelines" tone="muted" />
            <Text style={[styles.empty, {color: c.caption}]}>
              {t('workflows.empty', 'Bundle a chain of actions in `src/core/workflows/` to make one show up here.')}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1},
  head: {
    paddingHorizontal: wiredSpace.lg,
    paddingTop: wiredSpace.lg,
    paddingBottom: wiredSpace.md,
  },
  title: {...wiredType.displayMid, marginTop: wiredSpace.xs},
  subtitle: {fontSize: 12, marginTop: 4},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wiredSpace.lg,
    paddingVertical: wiredSpace.md,
  },
  body: {flex: 1},
  titleRow: {
    ...wiredType.uiHeading,
  },
  meta: {
    ...wiredType.meta,
    marginTop: 2,
    textTransform: 'uppercase',
  },
  runText: {
    ...wiredType.kicker,
    marginLeft: wiredSpace.md,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: wiredSpace.xxl,
    gap: wiredSpace.sm,
  },
  empty: {
    textAlign: 'center',
    paddingHorizontal: wiredSpace.xl,
    ...wiredType.bodySmall,
  },
});
