import {ActionManifest} from './manifest';
import {FilePointer} from './files';

/**
 * Inputs as resolved at run time. Keys correspond to ActionInputDef.name.
 * A single input may be a FilePointer, an array, a string, or a URL string.
 */
export type ActionInputValue =
  | FilePointer
  | FilePointer[]
  | string
  | string[];

export type ActionInputs = Record<string, ActionInputValue>;

export type ActionParameterValue = string | number | boolean;
export type ActionParams = Record<string, ActionParameterValue>;

export type ActionOutputValue = FilePointer | FilePointer[] | string;
export type ActionOutputs = Record<string, ActionOutputValue>;

export interface ActionContext {
  readonly actionID: string;
  readonly invocationID: string;
  readonly workspaceID: string | null;
  readonly startedAt: number;
  readonly logger: {
    info: (msg: string, meta?: Record<string, unknown>) => void;
    warn: (msg: string, meta?: Record<string, unknown>) => void;
    error: (msg: string, meta?: Record<string, unknown>) => void;
  };
  /** Throws CancellationError when cancellation requested. */
  readonly checkCancellation: () => void;
}

export class CancellationError extends Error {
  constructor() {
    super('Action cancelled');
    this.name = 'CancellationError';
  }
}

export interface ActionHandler {
  /** A symbolic id (e.g. "native.imageToPDF") that manifests reference. */
  readonly handlerID: string;
  run(
    manifest: ActionManifest,
    inputs: ActionInputs,
    params: ActionParams,
    ctx: ActionContext,
  ): Promise<ActionOutputs>;
}
