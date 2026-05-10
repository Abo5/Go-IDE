import {HttpClient} from './httpClient';
import {
  ResolveRequest,
  ResolveResponse,
  ResolveResponseSchema,
} from './types';

export class ModuleResolverClient {
  constructor(private readonly http: HttpClient) {}

  async resolve(req: ResolveRequest, signal?: AbortSignal): Promise<ResolveResponse> {
    const raw = await this.http.postJSON<ResolveRequest, unknown>(
      '/v1/modules/resolve',
      req,
      {signal},
    );
    return ResolveResponseSchema.parse(raw);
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
