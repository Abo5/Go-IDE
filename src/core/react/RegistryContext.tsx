import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import {ActionRegistry} from '../actionRegistry';
import {bootstrap, BootstrapOptions} from '../bootstrap';
import {WorkflowRegistry} from '../workflowRegistry';
import {
  ActionInputs,
  ActionManifest,
  ActionOutputs,
  ActionParams,
  FileType,
  WorkflowDefinition,
  fileTypeAcceptsMime,
} from '../types';

interface RegistryContextValue {
  registry: ActionRegistry;
  workflows: WorkflowRegistry;
}

const RegistryContext = createContext<RegistryContextValue | null>(null);

export interface RegistryProviderProps {
  children: ReactNode;
  /** Pre-built registry. Tests pass one in to control wiring. */
  registry?: ActionRegistry;
  /** Pre-built workflow registry. Tests pass one in. */
  workflows?: WorkflowRegistry;
  /** Bootstrap options when no registry/workflows supplied. */
  bootstrapOptions?: BootstrapOptions;
}

export function RegistryProvider({
  children,
  registry,
  workflows,
  bootstrapOptions,
}: RegistryProviderProps): React.JSX.Element {
  const value = useMemo<RegistryContextValue>(() => {
    if (registry && workflows) {return {registry, workflows};}
    if (registry || workflows) {
      // Mixed mode: bootstrap whichever is missing.
      const built = bootstrap(bootstrapOptions);
      return {
        registry: registry ?? built.registry,
        workflows: workflows ?? built.workflows,
      };
    }
    const built = bootstrap(bootstrapOptions);
    return {registry: built.registry, workflows: built.workflows};
  }, [registry, workflows, bootstrapOptions]);
  return (
    <RegistryContext.Provider value={value}>
      {children}
    </RegistryContext.Provider>
  );
}

export function useRegistry(): ActionRegistry {
  const ctx = useContext(RegistryContext);
  if (!ctx) {
    throw new Error('useRegistry must be used inside <RegistryProvider>');
  }
  return ctx.registry;
}

export function useWorkflowRegistry(): WorkflowRegistry {
  const ctx = useContext(RegistryContext);
  if (!ctx) {
    throw new Error(
      'useWorkflowRegistry must be used inside <RegistryProvider>',
    );
  }
  return ctx.workflows;
}

export function useWorkflows(): readonly WorkflowDefinition[] {
  const wfs = useWorkflowRegistry();
  return useMemo(() => wfs.list(), [wfs]);
}

/**
 * Returns the list of registered actions, optionally filtered by an input
 * MIME type so a Share Sheet sees only actions that accept its file.
 */
export function useActions(filter?: {mime?: string}): readonly ActionManifest[] {
  const registry = useRegistry();
  return useMemo(() => {
    const all = registry.list();
    if (!filter?.mime) {return all;}
    return all.filter(m =>
      m.inputs.some(input => fileTypeAcceptsMime(input.type as FileType, filter.mime!)),
    );
  }, [registry, filter?.mime]);
}

export interface UseRunActionState {
  running: boolean;
  error: Error | null;
  outputs: ActionOutputs | null;
}

export interface UseRunActionResult extends UseRunActionState {
  run: (
    actionID: string,
    inputs: ActionInputs,
    params?: ActionParams,
    workspaceID?: string,
  ) => Promise<ActionOutputs>;
  reset: () => void;
}

const INITIAL: UseRunActionState = {running: false, error: null, outputs: null};

export function useRunAction(): UseRunActionResult {
  const registry = useRegistry();
  const [state, setState] = useState<UseRunActionState>(INITIAL);

  const run = useCallback(
    async (
      actionID: string,
      inputs: ActionInputs,
      params: ActionParams = {},
      workspaceID?: string,
    ): Promise<ActionOutputs> => {
      setState({running: true, error: null, outputs: null});
      try {
        const outputs = await registry.run(actionID, inputs, params, {
          workspaceID: workspaceID ?? null,
        });
        setState({running: false, error: null, outputs});
        return outputs;
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        setState({running: false, error: e, outputs: null});
        throw e;
      }
    },
    [registry],
  );

  const reset = useCallback(() => setState(INITIAL), []);

  return {...state, run, reset};
}
