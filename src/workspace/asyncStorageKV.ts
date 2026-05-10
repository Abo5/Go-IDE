/**
 * AsyncStorage adapter for KVStore. Imports `@react-native-async-storage/
 * async-storage` lazily so platforms without the package (jest in node)
 * don't crash on module evaluation.
 *
 * To use:
 *   const kv = await AsyncStorageKVStore.fromModule();
 *   const persistence = new KVWorkspacePersistence(kv);
 */
import {KVStore} from './persistence';

export interface AsyncStorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
  multiRemove?(keys: readonly string[]): Promise<void>;
}

export class AsyncStorageKVStore implements KVStore {
  constructor(private readonly storage: AsyncStorageLike) {}

  /**
   * Loads the AsyncStorage default export and wraps it. Returns null if
   * the package is not installed (e.g., on web or jest with no mock).
   */
  static async fromModule(): Promise<AsyncStorageKVStore | null> {
    try {
      // Dynamic import keeps jest happy when the package is mocked or absent.
      const mod: {default?: AsyncStorageLike} = await import(
        // @ts-ignore — optional peer
        '@react-native-async-storage/async-storage'
      );
      const storage = mod.default ?? (mod as unknown as AsyncStorageLike);
      if (!storage || typeof (storage as AsyncStorageLike).getItem !== 'function') {
        return null;
      }
      return new AsyncStorageKVStore(storage);
    } catch {
      return null;
    }
  }

  get(key: string): Promise<string | null> {
    return this.storage.getItem(key);
  }
  set(key: string, value: string): Promise<void> {
    return this.storage.setItem(key, value);
  }
  remove(key: string): Promise<void> {
    return this.storage.removeItem(key);
  }
  async keys(prefix: string): Promise<readonly string[]> {
    const all = await this.storage.getAllKeys();
    return all.filter(k => k.startsWith(prefix));
  }
}
