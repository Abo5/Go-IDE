import {FilePointer} from '../core/types';
import {SharedFileResolver, SharedFileToken} from './types';

/**
 * Dev / test resolver. Production wires `CodexFilesNative` so tokens are
 * pulled from the App Group container.
 */
export class InMemorySharedFileResolver implements SharedFileResolver {
  private readonly map = new Map<string, SharedFileToken>();

  async resolve(token: string): Promise<SharedFileToken | null> {
    return this.map.get(token) ?? null;
  }

  /** Test helper: stage a token + files. */
  put(token: string, files: readonly FilePointer[]): void {
    this.map.set(token, {token, files});
  }

  /** Test helper: clear all tokens. */
  clear(): void {
    this.map.clear();
  }
}
