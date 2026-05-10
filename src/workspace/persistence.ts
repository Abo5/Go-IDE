import {
  Workspace,
  WorkspaceFile,
  WorkspaceFileSchema,
  WorkspaceSchema,
} from './types';
import {WorkspacePersistence} from './store';

/**
 * Minimal key/value store contract. The persistence layer doesn't care
 * whether it's MMKV, AsyncStorage, SQLite, or in-memory — it just needs
 * `get` / `set` / `remove` / `keys`. New backends are 30-line wrappers.
 */
export interface KVStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  /** All keys with the given prefix. */
  keys(prefix: string): Promise<readonly string[]>;
}

export class MemoryKVStore implements KVStore {
  private readonly map = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.map.get(key) ?? null;
  }
  async set(key: string, value: string): Promise<void> {
    this.map.set(key, value);
  }
  async remove(key: string): Promise<void> {
    this.map.delete(key);
  }
  async keys(prefix: string): Promise<readonly string[]> {
    const out: string[] = [];
    for (const k of this.map.keys()) {
      if (k.startsWith(prefix)) {out.push(k);}
    }
    return out;
  }
  /** Test helper. */
  size(): number { return this.map.size; }
}

const KEY_PREFIX = 'codex.v1.';
const WS_KEY_PREFIX = `${KEY_PREFIX}ws.`;
const FILE_META_PREFIX = `${KEY_PREFIX}file.meta.`;
const FILE_BODY_PREFIX = `${KEY_PREFIX}file.body.`;

function wsKey(id: string): string {
  return `${WS_KEY_PREFIX}${id}`;
}
function fileMetaKey(workspaceID: string, path: string): string {
  return `${FILE_META_PREFIX}${workspaceID}::${path}`;
}
function fileBodyKey(workspaceID: string, path: string): string {
  return `${FILE_BODY_PREFIX}${workspaceID}::${path}`;
}

/**
 * KV-backed persistence. Pluggable storage means tests use Memory and
 * production uses AsyncStorage / MMKV without store-side code changes.
 */
export class KVWorkspacePersistence implements WorkspacePersistence {
  constructor(private readonly kv: KVStore) {}

  async loadAll(): Promise<{
    workspaces: readonly Workspace[];
    files: readonly WorkspaceFile[];
  }> {
    const wsKeys = await this.kv.keys(WS_KEY_PREFIX);
    const workspaces: Workspace[] = [];
    for (const k of wsKeys) {
      const raw = await this.kv.get(k);
      if (!raw) {continue;}
      try {
        workspaces.push(WorkspaceSchema.parse(JSON.parse(raw)));
      } catch {
        // Skip malformed entries — never crash the app on corrupt storage.
      }
    }
    const fileKeys = await this.kv.keys(FILE_META_PREFIX);
    const files: WorkspaceFile[] = [];
    for (const k of fileKeys) {
      const raw = await this.kv.get(k);
      if (!raw) {continue;}
      try {
        files.push(WorkspaceFileSchema.parse(JSON.parse(raw)));
      } catch {
        // Skip.
      }
    }
    return {workspaces, files};
  }

  async saveWorkspace(workspace: Workspace): Promise<void> {
    await this.kv.set(wsKey(workspace.id), JSON.stringify(workspace));
  }

  async deleteWorkspace(id: string): Promise<void> {
    await this.kv.remove(wsKey(id));
    // Cascade meta + body keys for this workspace.
    const metaKeys = await this.kv.keys(`${FILE_META_PREFIX}${id}::`);
    const bodyKeys = await this.kv.keys(`${FILE_BODY_PREFIX}${id}::`);
    for (const k of [...metaKeys, ...bodyKeys]) {
      await this.kv.remove(k);
    }
  }

  async saveFile(file: WorkspaceFile, content: string): Promise<void> {
    await this.kv.set(
      fileMetaKey(file.workspaceID, file.path),
      JSON.stringify(file),
    );
    if (!file.isDirectory) {
      await this.kv.set(fileBodyKey(file.workspaceID, file.path), content);
    }
  }

  async loadFile(workspaceID: string, path: string): Promise<string | null> {
    return this.kv.get(fileBodyKey(workspaceID, path));
  }

  async deleteFile(workspaceID: string, path: string): Promise<void> {
    await this.kv.remove(fileMetaKey(workspaceID, path));
    await this.kv.remove(fileBodyKey(workspaceID, path));
    // For directories, cascade.
    const childMetas = await this.kv.keys(
      `${FILE_META_PREFIX}${workspaceID}::${path}/`,
    );
    const childBodies = await this.kv.keys(
      `${FILE_BODY_PREFIX}${workspaceID}::${path}/`,
    );
    for (const k of [...childMetas, ...childBodies]) {
      await this.kv.remove(k);
    }
  }
}
