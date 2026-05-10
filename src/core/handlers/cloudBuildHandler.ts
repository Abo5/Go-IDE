import {
  ActionContext,
  ActionHandler,
  ActionInputs,
  ActionManifest,
  ActionOutputs,
  ActionParams,
} from '../types';
import {BuildClient} from '../../cloud/buildClient';
import {WorkspaceSnapshotter} from '../../cloud/snapshotter';
import {WorkspaceStore} from '../../workspace/store';

export interface CloudBuildHandlerDeps {
  buildClient: BuildClient;
  workspaceStore: WorkspaceStore;
  /** Override snapshotter for tests. */
  snapshotter?: WorkspaceSnapshotter;
}

/**
 * Handler for `com.codex.actions.cloud_build_go`.
 *
 * Flow:
 *   1. Build a snapshot manifest from the workspace (paths + hashes).
 *   2. Register it with the build service. The server reports
 *      `missingFiles` — content hashes it doesn't have bytes for yet.
 *   3. Upload each missing file's bytes via PUT.
 *   4. POST /v1/build with the snapshot key.
 *   5. Format stdout/stderr + exit + duration into a single text output.
 */
export class CloudBuildHandler implements ActionHandler {
  readonly handlerID = 'cloud.buildGo';
  private readonly deps: CloudBuildHandlerDeps;

  constructor(deps: CloudBuildHandlerDeps) {
    this.deps = deps;
  }

  async run(
    _manifest: ActionManifest,
    inputs: ActionInputs,
    params: ActionParams,
    ctx: ActionContext,
  ): Promise<ActionOutputs> {
    const wsID = String(inputs.workspaceID ?? '');
    if (!wsID) {
      throw new Error('cloud.buildGo: workspaceID input is required');
    }
    const command = String(params.command ?? 'build');
    if (!['build', 'test', 'vet'].includes(command)) {
      throw new Error(`cloud.buildGo: unsupported command "${command}"`);
    }

    const snapshotter =
      this.deps.snapshotter ?? new WorkspaceSnapshotter(this.deps.workspaceStore);
    const manifest = snapshotter.build(wsID);

    if (manifest.files.length === 0) {
      throw new Error('cloud.buildGo: workspace is empty');
    }

    ctx.logger.info('registering snapshot', {
      workspaceID: wsID,
      files: manifest.files.length,
    });
    const snapshot = await this.deps.buildClient.registerSnapshot(manifest);

    if (snapshot.missingFiles.length > 0) {
      ctx.logger.info('uploading missing file content', {
        missing: snapshot.missingFiles.length,
      });
      for (const hash of snapshot.missingFiles) {
        const content = snapshotter.contentFor(hash);
        if (content === null) {
          // Should not happen if the snapshotter built the manifest, but
          // keep the failure mode loud rather than silent.
          throw new Error(
            `cloud.buildGo: no local content for missing hash ${hash}`,
          );
        }
        await this.deps.buildClient.uploadSnapshotFile(hash, content);
      }
    }

    ctx.logger.info('cloud build invoked', {
      workspaceID: wsID,
      command,
      snapshotKey: snapshot.snapshotKey,
    });
    const resp = await this.deps.buildClient.run({
      workspaceId: wsID,
      snapshotKey: snapshot.snapshotKey,
      command: command as 'build' | 'test' | 'vet',
    });

    return {
      stdout: formatOutput(resp.stdout, resp.stderr, resp.exitCode, resp.durationMs),
    };
  }
}

function formatOutput(
  stdout: string,
  stderr: string,
  exitCode: number,
  durationMs: number,
): string {
  const lines: string[] = [];
  if (stdout) {lines.push(stdout.trimEnd());}
  if (stderr) {
    lines.push('');
    lines.push('STDERR:');
    lines.push(stderr.trimEnd());
  }
  lines.push('');
  lines.push(`exit ${exitCode} • ${durationMs}ms`);
  return lines.join('\n');
}
