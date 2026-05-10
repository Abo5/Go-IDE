import {
  ActionContext,
  ActionHandler,
  ActionInputs,
  ActionManifest,
  ActionOutputs,
  ActionParams,
  AuditSink,
  CancellationError,
  Capability,
  CapabilityDeniedError,
  InMemoryAuditSink,
  parseManifest,
} from './types';
import {CapabilityPolicy, AllowAllPolicy} from './capabilityPolicy';

export interface RegistryDeps {
  policy?: CapabilityPolicy;
  audit?: AuditSink;
  /** Returns epoch ms. Override in tests for determinism. */
  now?: () => number;
  /** Returns a unique invocation id. Override in tests. */
  invocationID?: () => string;
}

export interface RunOptions {
  workspaceID?: string | null;
  cancelSignal?: AbortSignal;
  /** Per-invocation logger override. */
  loggerName?: string;
}

export class ActionNotFoundError extends Error {
  readonly actionID: string;
  constructor(actionID: string) {
    super(`No manifest registered for action "${actionID}"`);
    this.name = 'ActionNotFoundError';
    this.actionID = actionID;
  }
}

export class HandlerNotFoundError extends Error {
  readonly handlerID: string;
  readonly actionID: string;
  constructor(handlerID: string, actionID: string) {
    super(
      `Handler "${handlerID}" not registered (required by action "${actionID}")`,
    );
    this.name = 'HandlerNotFoundError';
    this.handlerID = handlerID;
    this.actionID = actionID;
  }
}

export class InputValidationError extends Error {
  readonly actionID: string;
  readonly missing: readonly string[];
  constructor(actionID: string, missing: readonly string[]) {
    super(
      `Invalid inputs for action "${actionID}": missing required field(s) ${missing.join(', ')}`,
    );
    this.name = 'InputValidationError';
    this.actionID = actionID;
    this.missing = missing;
  }
}

export class ActionRegistry {
  private readonly manifests = new Map<string, ActionManifest>();
  private readonly handlers = new Map<string, ActionHandler>();
  private readonly policy: CapabilityPolicy;
  private readonly audit: AuditSink;
  private readonly now: () => number;
  private readonly newInvocationID: () => string;

  constructor(deps: RegistryDeps = {}) {
    this.policy = deps.policy ?? new AllowAllPolicy();
    this.audit = deps.audit ?? new InMemoryAuditSink();
    this.now = deps.now ?? (() => Date.now());
    let counter = 0;
    this.newInvocationID =
      deps.invocationID ??
      (() => `inv_${this.now().toString(36)}_${(counter++).toString(36)}`);
  }

  registerManifest(raw: unknown): ActionManifest {
    const manifest = parseManifest(raw);
    if (this.manifests.has(manifest.id)) {
      throw new Error(`Action "${manifest.id}" already registered`);
    }
    this.manifests.set(manifest.id, manifest);
    return manifest;
  }

  registerHandler(handler: ActionHandler): void {
    if (this.handlers.has(handler.handlerID)) {
      throw new Error(`Handler "${handler.handlerID}" already registered`);
    }
    this.handlers.set(handler.handlerID, handler);
  }

  /**
   * Replaces the handler for `handler.handlerID`. Use when a feature is
   * dynamically wired (e.g. cloud handler swaps in once a URL is set).
   * Does not throw on missing existing handler — registers if absent.
   */
  replaceHandler(handler: ActionHandler): void {
    this.handlers.set(handler.handlerID, handler);
  }

  hasAction(actionID: string): boolean {
    return this.manifests.has(actionID);
  }

  getManifest(actionID: string): ActionManifest {
    const m = this.manifests.get(actionID);
    if (!m) {throw new ActionNotFoundError(actionID);}
    return m;
  }

  list(): readonly ActionManifest[] {
    return Array.from(this.manifests.values());
  }

  getAuditSink(): AuditSink {
    return this.audit;
  }

  async run(
    actionID: string,
    inputs: ActionInputs,
    params: ActionParams,
    opts: RunOptions = {},
  ): Promise<ActionOutputs> {
    const manifest = this.getManifest(actionID);
    const handler = this.handlers.get(manifest.handler);
    if (!handler) {
      throw new HandlerNotFoundError(manifest.handler, actionID);
    }

    const workspaceID = opts.workspaceID ?? null;

    // 1. Capability gate.
    const denied = this.findDeniedCapability(manifest.capabilities, {
      actionID,
      workspaceID,
    });
    if (denied) {
      this.recordAudit({
        actionID,
        workspaceID,
        startedAt: this.now(),
        finishedAt: this.now(),
        capabilities: manifest.capabilities,
        status: 'denied',
        error: new CapabilityDeniedError(denied, actionID),
      });
      throw new CapabilityDeniedError(denied, actionID);
    }

    // 2. Input validation against manifest.
    const missing = this.findMissingInputs(manifest, inputs);
    if (missing.length > 0) {
      throw new InputValidationError(actionID, missing);
    }

    // 3. Build context.
    const invocationID = this.newInvocationID();
    const startedAt = this.now();
    const ctx: ActionContext = {
      actionID,
      invocationID,
      workspaceID,
      startedAt,
      logger: this.makeLogger(invocationID, actionID),
      checkCancellation: () => {
        if (opts.cancelSignal?.aborted) {
          throw new CancellationError();
        }
      },
    };

    // 4. Dispatch + audit.
    try {
      const outputs = await handler.run(manifest, inputs, params, ctx);
      const finishedAt = this.now();
      this.recordAudit({
        actionID,
        workspaceID,
        startedAt,
        finishedAt,
        capabilities: manifest.capabilities,
        status: 'ok',
      });
      return outputs;
    } catch (err) {
      const finishedAt = this.now();
      const status = err instanceof CancellationError ? 'cancelled' : 'error';
      this.recordAudit({
        actionID,
        workspaceID,
        startedAt,
        finishedAt,
        capabilities: manifest.capabilities,
        status,
        error: err instanceof Error ? err : new Error(String(err)),
      });
      throw err;
    }
  }

  private findDeniedCapability(
    capabilities: readonly Capability[],
    ctx: {actionID: string; workspaceID: string | null},
  ): Capability | null {
    for (const cap of capabilities) {
      if (!this.policy.isGranted(cap, ctx)) {return cap;}
    }
    return null;
  }

  private findMissingInputs(
    manifest: ActionManifest,
    inputs: ActionInputs,
  ): string[] {
    const missing: string[] = [];
    for (const def of manifest.inputs) {
      if (!def.required) {continue;}
      const v = inputs[def.name];
      if (v === undefined || v === null) {
        missing.push(def.name);
        continue;
      }
      if (def.multiple && Array.isArray(v) && v.length === 0) {
        missing.push(def.name);
      }
    }
    return missing;
  }

  private makeLogger(invocationID: string, actionID: string) {
    const prefix = `[action:${actionID}][${invocationID}]`;
    return {
      info: (msg: string, meta?: Record<string, unknown>) =>

        console.info(prefix, msg, meta ?? ''),
      warn: (msg: string, meta?: Record<string, unknown>) =>

        console.warn(prefix, msg, meta ?? ''),
      error: (msg: string, meta?: Record<string, unknown>) =>

        console.error(prefix, msg, meta ?? ''),
    };
  }

  private recordAudit(args: {
    actionID: string;
    workspaceID: string | null;
    startedAt: number;
    finishedAt: number;
    capabilities: readonly Capability[];
    status: 'ok' | 'error' | 'cancelled' | 'denied';
    error?: Error;
  }): void {
    this.audit.record({
      invocationID: this.newInvocationID(),
      actionID: args.actionID,
      workspaceID: args.workspaceID,
      startedAt: args.startedAt,
      finishedAt: args.finishedAt,
      durationMs: Math.max(0, args.finishedAt - args.startedAt),
      capabilitiesUsed: args.capabilities,
      status: args.status,
      errorName: args.error?.name,
      errorMessage: args.error?.message,
    });
  }
}
