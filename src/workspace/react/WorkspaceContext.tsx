import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {WorkspaceStore} from '../store';
import {KVStore, KVWorkspacePersistence, MemoryKVStore} from '../persistence';
import {Workspace, WorkspaceFile} from '../types';

interface WorkspaceContextValue {
  store: WorkspaceStore;
  workspaces: readonly Workspace[];
  activeID: string | null;
  setActiveID: (id: string | null) => void;
  reload: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export interface WorkspaceProviderProps {
  children: ReactNode;
  /** Pre-built store (tests pass one in to control wiring). */
  store?: WorkspaceStore;
  /** Backing storage; defaults to MemoryKVStore. */
  kv?: KVStore;
}

export function WorkspaceProvider({
  children,
  store,
  kv,
}: WorkspaceProviderProps): React.JSX.Element {
  const persistedRef = useRef(false);
  const [tick, setTick] = useState(0);

  const finalStore = useMemo(() => {
    if (store) {return store;}
    const persistence = new KVWorkspacePersistence(kv ?? new MemoryKVStore());
    return new WorkspaceStore({persistence});
  }, [store, kv]);

  const [activeID, setActiveID] = useState<string | null>(null);

  // On first mount, hydrate persisted workspaces (if any).
  useEffect(() => {
    if (persistedRef.current) {return;}
    persistedRef.current = true;
    // Best-effort: persistence is optional. Treat any failure as "no
    // workspaces yet" — the user can create one.
    (async () => {
      // The store doesn't expose hydration directly; we read via persistence
      // and replay into the store.
      try {
        const persistence = (
          finalStore as unknown as {persistence?: KVWorkspacePersistence}
        ).persistence;
        if (!persistence) {return;}
        const {workspaces, files} = await persistence.loadAll();
        for (const ws of workspaces) {
          if (!finalStore.hasWorkspace(ws.id)) {
            await finalStore.createWorkspace({id: ws.id, name: ws.name});
          }
        }
        for (const f of files) {
          if (f.isDirectory) {
            await finalStore.createDirectory({
              workspaceID: f.workspaceID,
              path: f.path,
            });
          } else {
            const body = (await persistence.loadFile(f.workspaceID, f.path)) ?? '';
            await finalStore.writeFile({
              workspaceID: f.workspaceID,
              path: f.path,
              content: body,
            });
          }
        }
        setTick(t => t + 1);
      } catch {
        // ignore
      }
    })();
  }, [finalStore]);

  const reload = useCallback(() => setTick(t => t + 1), []);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      store: finalStore,
      workspaces: finalStore.listWorkspaces(),
      activeID,
      setActiveID,
      reload,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finalStore, activeID, tick],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspaceStore(): WorkspaceStore {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspaceStore must be used inside <WorkspaceProvider>');
  }
  return ctx.store;
}

export function useWorkspaces(): readonly Workspace[] {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspaces must be used inside <WorkspaceProvider>');
  }
  return ctx.workspaces;
}

export function useActiveWorkspaceID(): {
  id: string | null;
  setID: (id: string | null) => void;
} {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error(
      'useActiveWorkspaceID must be used inside <WorkspaceProvider>',
    );
  }
  return {id: ctx.activeID, setID: ctx.setActiveID};
}

export function useWorkspaceReload(): () => void {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspaceReload must be used inside <WorkspaceProvider>');
  }
  return ctx.reload;
}

/**
 * Convenience hook: lists files in a directory of the active workspace,
 * automatically reloading on context tick.
 */
export function useWorkspaceFiles(
  workspaceID: string | null,
  dirPath: string = '',
): readonly WorkspaceFile[] {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspaceFiles must be used inside <WorkspaceProvider>');
  }
  return useMemo(() => {
    if (!workspaceID) {return [];}
    try {
      return ctx.store.listFiles(workspaceID, dirPath);
    } catch {
      return [];
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceID, dirPath, ctx.store, ctx.workspaces]);
}
