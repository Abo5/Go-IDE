import {ActionRegistry, RegistryDeps} from './actionRegistry';
import {BUNDLED_MANIFESTS} from './manifests';
import {BUNDLED_WORKFLOWS} from './workflows';
import {WorkflowRegistry} from './workflowRegistry';
import {STUB_HANDLERS} from './handlers/stubHandlers';
import {ActionHandler} from './types';

export interface BootstrapOptions extends RegistryDeps {
  /** Override or add to the default stub handlers. Production wires native bridge handlers here. */
  handlers?: readonly ActionHandler[];
  /** If true, skip stub handlers entirely. Production sets this to true. */
  withoutStubHandlers?: boolean;
  /** If true, skip bundled workflow registration. */
  withoutBundledWorkflows?: boolean;
}

export interface Bootstrap {
  registry: ActionRegistry;
  workflows: WorkflowRegistry;
}

/**
 * Builds and seeds an ActionRegistry + WorkflowRegistry. Idempotent per
 * call — each call returns a fresh pair. The app holds one instance via
 * React Context.
 */
export function bootstrap(opts: BootstrapOptions = {}): Bootstrap {
  const registry = new ActionRegistry(opts);
  for (const raw of BUNDLED_MANIFESTS) {
    registry.registerManifest(raw);
  }
  if (!opts.withoutStubHandlers) {
    for (const handler of STUB_HANDLERS) {
      registry.registerHandler(handler);
    }
  }
  for (const handler of opts.handlers ?? []) {
    registry.registerHandler(handler);
  }

  const workflows = new WorkflowRegistry();
  if (!opts.withoutBundledWorkflows) {
    for (const raw of BUNDLED_WORKFLOWS) {
      workflows.register(raw);
    }
  }

  return {registry, workflows};
}

/**
 * Backwards-compatible alias — older code (and tests) called
 * `bootstrapRegistry()` and only needed the action registry.
 */
export function bootstrapRegistry(opts: BootstrapOptions = {}): ActionRegistry {
  return bootstrap(opts).registry;
}
