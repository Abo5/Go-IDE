import {KVStore} from '../workspace/persistence';
import {AppSettings, AppSettingsSchema, DEFAULT_SETTINGS} from './types';

const SETTINGS_KEY = 'codex.v1.settings';

/**
 * Stable wire shape for backups. The literal `kind` and
 * `schemaVersion` make malformed JSON easy to reject at import time.
 */
export interface SettingsBackup {
  kind: 'codex.settings.backup';
  schemaVersion: 1;
  exportedAt: number;
  appVersion: string;
  settings: AppSettings;
}

export class BackupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupValidationError';
  }
}

export class SettingsStore {
  private current: AppSettings = DEFAULT_SETTINGS;

  constructor(private readonly kv: KVStore) {}

  async load(): Promise<AppSettings> {
    const raw = await this.kv.get(SETTINGS_KEY);
    if (!raw) {
      this.current = DEFAULT_SETTINGS;
      return this.current;
    }
    try {
      const parsed = AppSettingsSchema.parse(JSON.parse(raw));
      this.current = parsed;
      return parsed;
    } catch {
      // Corrupt → reset to defaults instead of crashing.
      this.current = DEFAULT_SETTINGS;
      return this.current;
    }
  }

  snapshot(): AppSettings {
    return this.current;
  }

  async update(partial: Partial<AppSettings>): Promise<AppSettings> {
    const next = AppSettingsSchema.parse({...this.current, ...partial});
    this.current = next;
    await this.kv.set(SETTINGS_KEY, JSON.stringify(next));
    return next;
  }

  /**
   * Produces a JSON string the user can save anywhere and re-import
   * later. Sensitive fields (cloud URLs) are included; document this
   * clearly in the UI.
   */
  exportBackup(appVersion: string = '0.1.0'): string {
    const backup: SettingsBackup = {
      kind: 'codex.settings.backup',
      schemaVersion: 1,
      exportedAt: Date.now(),
      appVersion,
      settings: this.current,
    };
    return JSON.stringify(backup, null, 2);
  }

  /**
   * Imports a backup produced by `exportBackup`. Validates strictly:
   * unknown fields, missing fields, schema-version mismatch, and bad
   * JSON all throw `BackupValidationError`.
   */
  async importBackup(json: string): Promise<AppSettings> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch (e) {
      throw new BackupValidationError(`Not valid JSON: ${(e as Error).message}`);
    }
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (parsed as {kind?: unknown}).kind !== 'codex.settings.backup'
    ) {
      throw new BackupValidationError("Backup envelope kind is not 'codex.settings.backup'");
    }
    const env = parsed as {schemaVersion?: number; settings?: unknown};
    if (env.schemaVersion !== 1) {
      throw new BackupValidationError(
        `Unsupported backup schemaVersion: ${env.schemaVersion ?? 'missing'}`,
      );
    }
    const validated = AppSettingsSchema.safeParse(env.settings);
    if (!validated.success) {
      throw new BackupValidationError(
        `Settings shape invalid: ${validated.error.issues
          .map(i => `${i.path.join('.') || '<root>'}: ${i.message}`)
          .join('; ')}`,
      );
    }
    this.current = validated.data;
    await this.kv.set(SETTINGS_KEY, JSON.stringify(validated.data));
    return validated.data;
  }
}
