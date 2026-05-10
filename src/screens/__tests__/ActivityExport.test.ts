import {buildExport, filterEntries} from '../ActivityScreen';
import {AuditEntry} from '../../core/types';

const sample: AuditEntry = {
  invocationID: 'inv_1',
  actionID: 'com.codex.actions.image_to_pdf',
  workspaceID: 'ws_demo',
  startedAt: 1_700_000_000_000,
  finishedAt: 1_700_000_001_000,
  durationMs: 1000,
  capabilitiesUsed: ['read.shared', 'write.workspace'],
  status: 'ok',
};

describe('ActivityScreen — buildExport', () => {
  it('produces a valid JSON envelope', () => {
    const out = buildExport([sample]);
    const parsed = JSON.parse(out);
    expect(parsed.schemaVersion).toBe(1);
    expect(typeof parsed.exportedAt).toBe('number');
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0].actionID).toBe('com.codex.actions.image_to_pdf');
  });

  it('preserves entry order', () => {
    const a = {...sample, invocationID: 'a'};
    const b = {...sample, invocationID: 'b'};
    const c = {...sample, invocationID: 'c'};
    const parsed = JSON.parse(buildExport([a, b, c]));
    expect(parsed.entries.map((e: AuditEntry) => e.invocationID)).toEqual(['a', 'b', 'c']);
  });

  it('handles empty array', () => {
    const parsed = JSON.parse(buildExport([]));
    expect(parsed.entries).toEqual([]);
  });
});

describe('ActivityScreen — filterEntries', () => {
  const ok = {...sample, invocationID: 'i1', status: 'ok' as const};
  const err = {
    ...sample,
    invocationID: 'i2',
    actionID: 'com.codex.actions.ocr_text',
    status: 'error' as const,
  };
  const denied = {
    ...sample,
    invocationID: 'i3',
    actionID: 'com.codex.actions.cloud_build_go',
    status: 'denied' as const,
  };

  it('returns everything for status=all + empty query', () => {
    expect(filterEntries([ok, err, denied], 'all', '')).toHaveLength(3);
  });

  it('filters by status', () => {
    expect(filterEntries([ok, err, denied], 'error', '')).toEqual([err]);
    expect(filterEntries([ok, err, denied], 'denied', '')).toEqual([denied]);
  });

  it('filters by case-insensitive substring on actionID', () => {
    const r = filterEntries([ok, err, denied], 'all', 'OCR');
    expect(r).toEqual([err]);
  });

  it('combines status + query filters with AND', () => {
    const r = filterEntries([ok, err, denied], 'denied', 'cloud');
    expect(r).toEqual([denied]);
    const r2 = filterEntries([ok, err, denied], 'denied', 'image');
    expect(r2).toEqual([]);
  });

  it('trims whitespace in query', () => {
    expect(filterEntries([ok], 'all', '   image   ')).toHaveLength(1);
  });
});
