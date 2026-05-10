/**
 * Native bridge type contracts. These mirror the Swift implementations in
 * `ios-bridge/` and are validated at the JSON boundary (so a Swift drift
 * surfaces as a typed error, not a silent shape mismatch).
 *
 * Each interface here SHOULD match one TurboModule registered on the
 * Swift side. Tests pass plain objects; production code obtains them via
 * `getNativeBridges()`.
 */

export interface NativeTerminalEvent {
  /** stdout / stderr / clear / exit / parseError / unknownCommand */
  type: 'stdout' | 'stderr' | 'clear' | 'exit' | 'parseError' | 'unknownCommand';
  /** Set for stdout/stderr/parseError/unknownCommand */
  text?: string;
  /** Set for `exit` */
  exitCode?: number;
  /** Set for `parseError` */
  position?: number;
}

export interface CodexTerminalNative {
  /** Starts a new session bound to the workspace. Returns sessionID. */
  startSession(workspaceID: string | null): Promise<string>;

  /**
   * Streams events from the native side. The TS wrapper calls this
   * repeatedly and yields events; native returns up to N buffered events
   * per call. Returns an empty array when the session has finished and no
   * more events will arrive.
   */
  pollEvents(sessionID: string): Promise<readonly NativeTerminalEvent[]>;

  /** Submits a command line to the session. Resolves once accepted. */
  executeCommand(sessionID: string, line: string): Promise<void>;

  /** Cancels the in-flight command (if any). */
  cancel(sessionID: string): Promise<void>;

  /** Releases the session. */
  closeSession(sessionID: string): Promise<void>;
}

export interface NativeActionRunResult {
  /** outputs is JSON-serialized FilePointer / string / arrays. */
  outputs: Record<string, unknown>;
  durationMs: number;
}

export interface CodexActionsNative {
  list(): Promise<readonly Record<string, unknown>[]>; // raw manifests
  run(
    actionID: string,
    inputs: Record<string, unknown>,
    params: Record<string, unknown>,
    workspaceID: string | null,
  ): Promise<NativeActionRunResult>;
}

export interface CodexFilesNative {
  /** Stages a file from the system Share Sheet into the App Group. */
  stageSharedFile(sourcePath: string): Promise<{
    id: string;
    path: string;
    mime: string;
    sizeBytes: number;
    displayName: string;
  }>;

  /** Lists files in a workspace. Returns relative paths. */
  listWorkspaceFiles(workspaceID: string, dirPath: string): Promise<readonly {
    path: string;
    sizeBytes: number;
    isDirectory: boolean;
    updatedAt: number;
  }[]>;
}

/**
 * Android-only home-screen widget bridge. iOS uses WidgetKit which has
 * its own lifecycle (timeline reload from native), so the iOS bridge
 * doesn't expose this surface. `getNativeBridges` returns null here on
 * iOS so callers handle the absence gracefully.
 */
export interface CodexWidgetNative {
  /** Updates the "Recent Workspace" widget with the active workspace. */
  updateRecentWorkspace(id: string, name: string): Promise<void>;
  /** Clears the widget state — used when the active workspace is deleted. */
  clearRecentWorkspace(): Promise<void>;
}

export interface NativeBridges {
  terminal: CodexTerminalNative | null;
  actions: CodexActionsNative | null;
  files: CodexFilesNative | null;
  widget: CodexWidgetNative | null;
}

export class NativeBridgeMissingError extends Error {
  readonly bridge: keyof NativeBridges;
  constructor(bridge: keyof NativeBridges) {
    super(
      `Native bridge "${bridge}" is not available. ` +
        'Did you build the iOS app with the bridge module linked?',
    );
    this.name = 'NativeBridgeMissingError';
    this.bridge = bridge;
  }
}
