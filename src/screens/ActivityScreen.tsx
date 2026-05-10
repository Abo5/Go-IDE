import React, {useEffect, useMemo, useState} from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useRegistry} from '../core/react';
import {useThemeColors} from '../theme';
import {AuditEntry} from '../core/types';

/**
 * Status indicator colours, in the VS Code "git decoration" palette
 * shape — modified-green / error-red / muted-grey / warning-amber.
 * Kept as a static map (not theme-bound) because audit colours need
 * to mean the same thing in light + dark.
 */
const STATUS_COLOR: Record<AuditEntry['status'], string> = {
  ok: '#89D185',
  error: '#F48771',
  cancelled: '#969696',
  denied: '#CCA700',
};

type StatusFilter = 'all' | AuditEntry['status'];

const STATUS_FILTERS: readonly {key: StatusFilter; label: string}[] = [
  {key: 'all', label: 'All'},
  {key: 'ok', label: 'OK'},
  {key: 'error', label: 'Error'},
  {key: 'denied', label: 'Denied'},
  {key: 'cancelled', label: 'Cancelled'},
];

interface ExportEnvelope {
  schemaVersion: 1;
  exportedAt: number;
  appVersion: string;
  entries: readonly AuditEntry[];
}

function buildExport(entries: readonly AuditEntry[]): string {
  const env: ExportEnvelope = {
    schemaVersion: 1,
    exportedAt: Date.now(),
    appVersion: '0.1.0',
    entries,
  };
  return JSON.stringify(env, null, 2);
}

/** Filters audit entries by status + free-text search on actionID. */
export function filterEntries(
  entries: readonly AuditEntry[],
  status: StatusFilter,
  query: string,
): readonly AuditEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter(e => {
    if (status !== 'all' && e.status !== status) {return false;}
    if (q && !e.actionID.toLowerCase().includes(q)) {return false;}
    return true;
  });
}

export default function ActivityScreen(): React.JSX.Element {
  const registry = useRegistry();
  const c = useThemeColors();
  const styles = makeStyles(c);
  const [entries, setEntries] = useState<readonly AuditEntry[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const reload = React.useCallback(() => {
    setEntries(registry.getAuditSink().list());
  }, [registry]);

  useEffect(() => {
    reload();
    const t = setInterval(reload, 2000);
    return () => clearInterval(t);
  }, [reload]);

  const onRefresh = React.useCallback(() => {
    setRefreshing(true);
    reload();
    setRefreshing(false);
  }, [reload]);

  const filtered = useMemo(
    () => filterEntries(entries, statusFilter, query),
    [entries, statusFilter, query],
  );

  const onExport = React.useCallback(async () => {
    if (filtered.length === 0) {
      Alert.alert('Nothing to export', 'Run an action first or relax filters.');
      return;
    }
    try {
      await Share.share({
        message: buildExport(filtered),
        title: `Codex activity (${filtered.length} entries)`,
      });
    } catch (err) {
      Alert.alert('Export failed', (err as Error).message);
    }
  }, [filtered]);

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.toolbarText}>
          {filtered.length} / {entries.length} entr{entries.length === 1 ? 'y' : 'ies'}
        </Text>
        <View style={{flex: 1}} />
        <TouchableOpacity
          style={styles.exportBtn}
          onPress={onExport}
          accessibilityRole="button"
          disabled={filtered.length === 0}>
          <Text style={[styles.exportText, filtered.length === 0 && styles.exportTextDisabled]}>
            Export
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <TextInput
          style={styles.search}
          placeholder="Search by action id"
          placeholderTextColor="#8E8E93"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      <View style={styles.chipsRow}>
        {STATUS_FILTERS.map(f => {
          const active = statusFilter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              accessibilityRole="button"
              onPress={() => setStatusFilter(f.key)}
              style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <FlatList
        data={[...filtered].reverse()}
        keyExtractor={(e, i) => `${e.invocationID}-${i}`}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        renderItem={({item}) => (
          <View style={styles.row}>
            <View
              style={[styles.statusDot, {backgroundColor: STATUS_COLOR[item.status]}]}
            />
            <View style={styles.body}>
              <Text style={styles.title} numberOfLines={1}>
                {item.actionID}
              </Text>
              <Text style={styles.sub}>
                {item.status} • {item.durationMs}ms
                {item.workspaceID ? ` • ${item.workspaceID}` : ''}
              </Text>
              {item.errorMessage ? (
                <Text style={styles.error} numberOfLines={2}>
                  {item.errorMessage}
                </Text>
              ) : null}
            </View>
            <Text style={styles.time}>
              {new Date(item.startedAt).toLocaleTimeString()}
            </Text>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {entries.length === 0
                ? 'No actions run yet. Try one from the Actions tab.'
                : 'No entries match the current filter.'}
            </Text>
          </View>
        }
      />
    </View>
  );
}

// Exposed for tests.
export {buildExport};

// VS Code-style dynamic styles. Section dividers are 1-px hairlines;
// chips toggle between bordered/filled with the accent blue.
function makeStyles(c: ReturnType<typeof useThemeColors>) {
  return StyleSheet.create({
    container: {flex: 1, backgroundColor: c.paper},
    toolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    toolbarText: {color: c.caption, fontSize: 12},
    exportBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: c.hairline,
    },
    exportText: {color: c.accent, fontWeight: '600', fontSize: 12},
    exportTextDisabled: {color: c.disabled},
    searchWrap: {paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8},
    search: {
      borderWidth: 1,
      borderColor: c.hairline,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 13,
      color: c.ink,
      fontFamily: 'monospace',
      backgroundColor: c.panel,
    },
    chipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    chip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderWidth: 1,
      borderColor: c.hairline,
      backgroundColor: 'transparent',
    },
    chipActive: {backgroundColor: c.accent, borderColor: c.accent},
    chipText: {color: c.ink, fontSize: 12, fontWeight: '500'},
    chipTextActive: {color: '#FFFFFF'},
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.hairline,
    },
    statusDot: {
      width: 3,
      height: 28,
      marginRight: 12,
    },
    body: {flex: 1},
    title: {fontSize: 13, fontWeight: '600', color: c.ink, fontFamily: 'monospace'},
    sub: {fontSize: 11, color: c.caption, marginTop: 2, fontFamily: 'monospace'},
    error: {fontSize: 12, color: c.danger, marginTop: 4, fontFamily: 'monospace'},
    time: {fontSize: 11, color: c.caption, marginLeft: 8, fontFamily: 'monospace'},
    empty: {alignItems: 'center', paddingVertical: 64},
    emptyText: {color: c.caption, textAlign: 'center', paddingHorizontal: 24},
  });
}
