import {HttpClient} from './httpClient';
import {
  BuildRequest,
  BuildResponse,
  BuildResponseSchema,
  SnapshotManifestRequest,
  SnapshotManifestResponse,
  SnapshotManifestResponseSchema,
} from './types';

export class BuildClient {
  constructor(private readonly http: HttpClient) {}

  async run(req: BuildRequest, signal?: AbortSignal): Promise<BuildResponse> {
    const raw = await this.http.postJSON<BuildRequest, unknown>(
      '/v1/build',
      req,
      {signal},
    );
    return BuildResponseSchema.parse(raw);
  }

  /**
   * Registers a workspace snapshot manifest with the server. Returns a
   * `snapshotKey` to pass into `BuildRequest.snapshotKey`. The
   * `missingFiles` field lists hashes the server doesn't yet have bytes
   * for — upload them via `uploadSnapshotFile()` before calling `run()`.
   */
  async registerSnapshot(
    req: SnapshotManifestRequest,
    signal?: AbortSignal,
  ): Promise<SnapshotManifestResponse> {
    const raw = await this.http.postJSON<SnapshotManifestRequest, unknown>(
      '/v1/snapshots',
      req,
      {signal},
    );
    return SnapshotManifestResponseSchema.parse(raw);
  }

  /**
   * Uploads bytes for a single content hash. The server stores by hash so
   * repeated uploads are idempotent. Use `WorkspaceSnapshotter.contentFor`
   * to get the bytes that match a given hash in your manifest.
   */
  async uploadSnapshotFile(
    hash: string,
    content: string,
    signal?: AbortSignal,
  ): Promise<void> {
    await this.http.put(
      `/v1/snapshots/content/${encodeURIComponent(hash)}`,
      content,
      {
        signal,
        contentType: 'application/octet-stream',
        expectedStatus: [200, 201],
      },
    );
  }

  async health(signal?: AbortSignal): Promise<boolean> {
    try {
      await this.http.getJSON<{status: string}>('/healthz', {signal});
      return true;
    } catch {
      return false;
    }
  }
}
