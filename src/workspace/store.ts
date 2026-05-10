import {
  Workspace,
  WorkspaceError,
  WorkspaceFile,
  WorkspaceFileSchema,
  WorkspaceSchema,
} from './types';

export interface WorkspacePersistence {
  loadAll(): Promise<{
    workspaces: readonly Workspace[];
    files: readonly WorkspaceFile[];
  }>;
  saveWorkspace(workspace: Workspace): Promise<void>;
  deleteWorkspace(id: string): Promise<void>;
  saveFile(file: WorkspaceFile, content: string): Promise<void>;
  loadFile(workspaceID: string, path: string): Promise<string | null>;
  deleteFile(workspaceID: string, path: string): Promise<void>;
}

/**
 * In-memory workspace store. Production wires `persistence` to a real
 * implementation (FileManager-backed on iOS, SQLite-backed for metadata).
 * The store is the single source of truth; all CRUD goes through it.
 */
export class WorkspaceStore {
  private readonly workspaces = new Map<string, Workspace>();
  private readonly files = new Map<string, WorkspaceFile>();
  /** keyed by `workspaceID + ':' + path` */
  private readonly contents = new Map<string, string>();
  private readonly persistence?: WorkspacePersistence;
  private readonly now: () => number;

  constructor(deps: {persistence?: WorkspacePersistence; now?: () => number} = {}) {
    this.persistence = deps.persistence;
    this.now = deps.now ?? (() => Date.now());
  }

  // ---------- Workspaces ----------

  async createWorkspace(args: {id: string; name: string}): Promise<Workspace> {
    const ws = WorkspaceSchema.parse({
      id: args.id,
      name: args.name,
      createdAt: this.now(),
      updatedAt: this.now(),
      metadata: {},
    });
    if (this.workspaces.has(ws.id)) {
      throw new WorkspaceError('duplicate', `Workspace "${ws.id}" already exists`);
    }
    this.workspaces.set(ws.id, ws);
    await this.persistence?.saveWorkspace(ws);
    return ws;
  }

  getWorkspace(id: string): Workspace {
    const ws = this.workspaces.get(id);
    if (!ws) {throw new WorkspaceError('not_found', `Workspace "${id}" not found`);}
    return ws;
  }

  hasWorkspace(id: string): boolean {
    return this.workspaces.has(id);
  }

  listWorkspaces(): readonly Workspace[] {
    return Array.from(this.workspaces.values()).sort(
      (a, b) => b.updatedAt - a.updatedAt,
    );
  }

  async renameWorkspace(id: string, name: string): Promise<Workspace> {
    const ws = this.getWorkspace(id);
    const updated = WorkspaceSchema.parse({...ws, name, updatedAt: this.now()});
    this.workspaces.set(id, updated);
    await this.persistence?.saveWorkspace(updated);
    return updated;
  }

  async deleteWorkspace(id: string): Promise<void> {
    if (!this.workspaces.has(id)) {
      throw new WorkspaceError('not_found', `Workspace "${id}" not found`);
    }
    this.workspaces.delete(id);
    // Remove all files under it.
    for (const key of [...this.files.keys()]) {
      const file = this.files.get(key)!;
      if (file.workspaceID === id) {
        this.files.delete(key);
        this.contents.delete(key);
      }
    }
    await this.persistence?.deleteWorkspace(id);
  }

  // ---------- Files ----------

  async writeFile(args: {
    workspaceID: string;
    path: string;
    content: string;
  }): Promise<WorkspaceFile> {
    if (!this.workspaces.has(args.workspaceID)) {
      throw new WorkspaceError(
        'not_found',
        `Workspace "${args.workspaceID}" not found`,
      );
    }
    const file = WorkspaceFileSchema.parse({
      workspaceID: args.workspaceID,
      path: args.path,
      sizeBytes: byteLengthUTF8(args.content),
      isDirectory: false,
      updatedAt: this.now(),
    });
    const key = fileKey(file.workspaceID, file.path);
    if (this.files.get(key)?.isDirectory) {
      throw new WorkspaceError('is_directory', `"${args.path}" is a directory`);
    }
    this.files.set(key, file);
    this.contents.set(key, args.content);
    await this.touchWorkspace(args.workspaceID);
    await this.persistence?.saveFile(file, args.content);
    return file;
  }

  async createDirectory(args: {
    workspaceID: string;
    path: string;
  }): Promise<WorkspaceFile> {
    if (!this.workspaces.has(args.workspaceID)) {
      throw new WorkspaceError(
        'not_found',
        `Workspace "${args.workspaceID}" not found`,
      );
    }
    const dir = WorkspaceFileSchema.parse({
      workspaceID: args.workspaceID,
      path: args.path,
      sizeBytes: 0,
      isDirectory: true,
      updatedAt: this.now(),
    });
    const key = fileKey(dir.workspaceID, dir.path);
    if (this.files.has(key) && !this.files.get(key)?.isDirectory) {
      throw new WorkspaceError(
        'not_a_directory',
        `"${args.path}" exists and is a file`,
      );
    }
    this.files.set(key, dir);
    await this.touchWorkspace(args.workspaceID);
    return dir;
  }

  readFile(workspaceID: string, path: string): string {
    const key = fileKey(workspaceID, path);
    const file = this.files.get(key);
    if (!file) {
      throw new WorkspaceError('not_found', `File "${path}" not found`);
    }
    if (file.isDirectory) {
      throw new WorkspaceError('is_directory', `"${path}" is a directory`);
    }
    return this.contents.get(key) ?? '';
  }

  listFiles(workspaceID: string, dirPath: string = ''): readonly WorkspaceFile[] {
    if (!this.workspaces.has(workspaceID)) {
      throw new WorkspaceError(
        'not_found',
        `Workspace "${workspaceID}" not found`,
      );
    }
    const prefix = dirPath ? dirPath + '/' : '';
    const result: WorkspaceFile[] = [];
    for (const file of this.files.values()) {
      if (file.workspaceID !== workspaceID) {continue;}
      if (!file.path.startsWith(prefix)) {continue;}
      const remainder = file.path.slice(prefix.length);
      if (remainder.length === 0) {continue;}
      // Direct children only.
      if (remainder.includes('/')) {continue;}
      result.push(file);
    }
    return result.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) {return a.isDirectory ? -1 : 1;}
      return a.path.localeCompare(b.path);
    });
  }

  /**
   * Returns every file (and directory) in the workspace, recursively.
   * Useful for snapshot/export flows that need the full tree, not just
   * one directory's direct children.
   */
  listAllFiles(workspaceID: string): readonly WorkspaceFile[] {
    if (!this.workspaces.has(workspaceID)) {
      throw new WorkspaceError(
        'not_found',
        `Workspace "${workspaceID}" not found`,
      );
    }
    const result: WorkspaceFile[] = [];
    for (const file of this.files.values()) {
      if (file.workspaceID === workspaceID) {result.push(file);}
    }
    return result.sort((a, b) => a.path.localeCompare(b.path));
  }

  async deleteFile(workspaceID: string, path: string): Promise<void> {
    const key = fileKey(workspaceID, path);
    if (!this.files.has(key)) {
      throw new WorkspaceError('not_found', `Path "${path}" not found`);
    }
    const target = this.files.get(key)!;
    // Recursive delete for directories.
    const prefix = target.isDirectory ? path + '/' : null;
    this.files.delete(key);
    this.contents.delete(key);
    if (prefix) {
      for (const k of [...this.files.keys()]) {
        const f = this.files.get(k)!;
        if (f.workspaceID === workspaceID && f.path.startsWith(prefix)) {
          this.files.delete(k);
          this.contents.delete(k);
        }
      }
    }
    await this.touchWorkspace(workspaceID);
    await this.persistence?.deleteFile(workspaceID, path);
  }

  private async touchWorkspace(id: string): Promise<void> {
    const ws = this.workspaces.get(id);
    if (!ws) {return;}
    const updated = {...ws, updatedAt: this.now()};
    this.workspaces.set(id, updated);
  }
}

function fileKey(workspaceID: string, path: string): string {
  return workspaceID + ':' + path;
}

function byteLengthUTF8(s: string): number {
  // RN doesn't ship Node's Buffer in app code — count UTF-8 bytes manually.
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code < 0x80) {bytes += 1;}
    else if (code < 0x800) {bytes += 2;}
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else {bytes += 3;}
  }
  return bytes;
}
