import {MemoryKVStore} from '../../workspace/persistence';
import {SettingsStore, BackupValidationError} from '../store';
import {DEFAULT_SETTINGS} from '../types';

describe('SettingsStore', () => {
  it('returns defaults on first load', async () => {
    const store = new SettingsStore(new MemoryKVStore());
    const loaded = await store.load();
    expect(loaded).toEqual(DEFAULT_SETTINGS);
  });

  it('persists and reloads updates', async () => {
    const kv = new MemoryKVStore();
    const a = new SettingsStore(kv);
    await a.load();
    await a.update({theme: 'dark', locale: 'ar'});

    const b = new SettingsStore(kv);
    const loaded = await b.load();
    expect(loaded.theme).toBe('dark');
    expect(loaded.locale).toBe('ar');
  });

  it('falls back to defaults on corrupt storage', async () => {
    const kv = new MemoryKVStore();
    await kv.set('codex.v1.settings', 'not-json');
    const store = new SettingsStore(kv);
    const loaded = await store.load();
    expect(loaded).toEqual(DEFAULT_SETTINGS);
  });

  it('rejects unknown fields via strict schema', async () => {
    const kv = new MemoryKVStore();
    await kv.set(
      'codex.v1.settings',
      JSON.stringify({...DEFAULT_SETTINGS, surprise: true}),
    );
    const store = new SettingsStore(kv);
    const loaded = await store.load();
    expect(loaded).toEqual(DEFAULT_SETTINGS);
  });

  it('snapshot returns last loaded state', async () => {
    const store = new SettingsStore(new MemoryKVStore());
    await store.load();
    await store.update({telemetry: true});
    expect(store.snapshot().telemetry).toBe(true);
  });
});

describe('SettingsStore backup', () => {
  it('exportBackup → importBackup round-trips', async () => {
    const a = new SettingsStore(new MemoryKVStore());
    await a.load();
    await a.update({theme: 'dark', locale: 'ar', telemetry: true});
    const json = a.exportBackup('1.2.3');
    const parsed = JSON.parse(json);
    expect(parsed.kind).toBe('codex.settings.backup');
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.appVersion).toBe('1.2.3');
    expect(parsed.settings.theme).toBe('dark');

    const b = new SettingsStore(new MemoryKVStore());
    await b.load();
    const restored = await b.importBackup(json);
    expect(restored.theme).toBe('dark');
    expect(restored.locale).toBe('ar');
    expect(restored.telemetry).toBe(true);
  });

  it('importBackup persists to KV so a fresh load sees the imported state', async () => {
    const kv = new MemoryKVStore();
    const exporter = new SettingsStore(new MemoryKVStore());
    await exporter.load();
    await exporter.update({theme: 'dark'});

    const importer = new SettingsStore(kv);
    await importer.load();
    await importer.importBackup(exporter.exportBackup());

    const reload = new SettingsStore(kv);
    expect((await reload.load()).theme).toBe('dark');
  });

  it('rejects bad JSON', async () => {
    const s = new SettingsStore(new MemoryKVStore());
    await s.load();
    await expect(s.importBackup('{not-json')).rejects.toBeInstanceOf(
      BackupValidationError,
    );
  });

  it('rejects wrong envelope kind', async () => {
    const s = new SettingsStore(new MemoryKVStore());
    await s.load();
    const bogus = JSON.stringify({kind: 'something.else', schemaVersion: 1, settings: {}});
    await expect(s.importBackup(bogus)).rejects.toBeInstanceOf(BackupValidationError);
  });

  it('rejects unknown schemaVersion', async () => {
    const s = new SettingsStore(new MemoryKVStore());
    await s.load();
    const bogus = JSON.stringify({
      kind: 'codex.settings.backup',
      schemaVersion: 99,
      settings: DEFAULT_SETTINGS,
    });
    await expect(s.importBackup(bogus)).rejects.toBeInstanceOf(BackupValidationError);
  });

  it('rejects malformed settings', async () => {
    const s = new SettingsStore(new MemoryKVStore());
    await s.load();
    const bogus = JSON.stringify({
      kind: 'codex.settings.backup',
      schemaVersion: 1,
      settings: {theme: 'tealwithwhitespots'},
    });
    await expect(s.importBackup(bogus)).rejects.toBeInstanceOf(BackupValidationError);
  });
});
