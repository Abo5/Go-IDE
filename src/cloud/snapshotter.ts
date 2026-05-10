import {WorkspaceStore} from '../workspace/store';
import {SnapshotManifestRequest, SnapshotFile} from './types';

/**
 * Builds a snapshot manifest from a workspace + retains the contents
 * keyed by hash so callers can upload bytes for missing files reported
 * by the server.
 *
 * Hashes are computed via FNV-1a64 — fast, deterministic, good enough
 * as a content fingerprint for files this size. Production swaps in
 * SHA-256 once we ship cryptographic content addressing.
 */
export class WorkspaceSnapshotter {
  /** Cache of `hash → utf-8 content`. Rebuilt on every `build()`. */
  private contents = new Map<string, string>();

  constructor(private readonly store: WorkspaceStore) {}

  build(workspaceID: string): SnapshotManifestRequest {
    this.contents = new Map();
    const files = this.store.listAllFiles(workspaceID).filter(f => !f.isDirectory);
    const out: SnapshotFile[] = [];
    for (const file of files) {
      const content = this.store.readFile(workspaceID, file.path);
      const hash = fnv1a64(content);
      this.contents.set(hash, content);
      out.push({path: file.path, sizeBytes: file.sizeBytes, hash});
    }
    return {workspaceId: workspaceID, files: out};
  }

  /**
   * Returns the UTF-8 content for a hash that appeared in the most
   * recent `build()` output. Returns null if the hash isn't known —
   * which typically means `build()` hasn't been called for this
   * workspace yet, or the hash came from a different snapshotter.
   */
  contentFor(hash: string): string | null {
    return this.contents.get(hash) ?? null;
  }
}

/**
 * 64-bit FNV-1a (folded) over UTF-16 char codes. Output is 16 lowercase
 * hex chars. Good enough for change detection; not cryptographic.
 */
export function fnv1a64(s: string): string {
  // 64-bit prime + offset, expressed in BigInt so we don't lose precision.
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = (1n << 64n) - 1n;
  for (let i = 0; i < s.length; i++) {
    h ^= BigInt(s.charCodeAt(i));
    h = (h * prime) & mask;
  }
  return h.toString(16).padStart(16, '0');
}
