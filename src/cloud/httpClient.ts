import {ErrorBody, ErrorBodySchema} from './types';

export interface HttpClientOptions {
  baseURL: string;
  /** Per-request timeout in ms. */
  timeoutMs?: number;
  /** Number of retries for idempotent failures (network errors, 5xx). */
  retries?: number;
  /** Provide a fetch implementation (tests inject mocks). */
  fetchImpl?: typeof fetch;
  /** Auth header value, e.g. "Bearer abc". Optional. */
  authToken?: () => string | null;
}

export class CloudError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'CloudError';
    this.status = status;
    this.code = code;
  }
}

export class CloudTimeoutError extends Error {
  constructor() {
    super('Cloud request timed out');
    this.name = 'CloudTimeoutError';
  }
}

interface RawRequestOptions {
  signal?: AbortSignal;
  contentType?: string;
  expectedStatus?: readonly number[];
}

export class HttpClient {
  private readonly opts: Required<Pick<HttpClientOptions, 'baseURL' | 'timeoutMs' | 'retries'>> &
    Pick<HttpClientOptions, 'fetchImpl' | 'authToken'>;

  constructor(opts: HttpClientOptions) {
    if (!opts.baseURL) {throw new Error('baseURL is required');}
    this.opts = {
      baseURL: opts.baseURL.replace(/\/$/, ''),
      timeoutMs: opts.timeoutMs ?? 15_000,
      retries: opts.retries ?? 1,
      fetchImpl: opts.fetchImpl,
      authToken: opts.authToken,
    };
  }

  async postJSON<TReq, TResp>(
    path: string,
    body: TReq,
    opts: {signal?: AbortSignal} = {},
  ): Promise<TResp> {
    return this.requestJSON<TResp>('POST', path, body, opts);
  }

  async getJSON<TResp>(
    path: string,
    opts: {signal?: AbortSignal} = {},
  ): Promise<TResp> {
    return this.requestJSON<TResp>('GET', path, undefined, opts);
  }

  /**
   * PUT raw bytes (or a UTF-8 string). Used for snapshot file uploads.
   * Does not parse the response; resolves on any 2xx in `expectedStatus`.
   */
  async put(
    path: string,
    body: string | Uint8Array,
    opts: RawRequestOptions = {},
  ): Promise<void> {
    const url = this.url(path);
    const expected = opts.expectedStatus ?? [200, 201, 204];
    const attempts = Math.max(1, this.opts.retries + 1);
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        await this.singleRaw('PUT', url, body, opts, expected);
        return;
      } catch (err) {
        lastErr = err;
        if (!shouldRetry(err) || attempt === attempts - 1) {throw err;}
        await sleep(Math.min(500 * Math.pow(2, attempt), 4000));
      }
    }
    throw lastErr ?? new Error('unreachable');
  }

  // -------- internals --------

  private url(path: string): string {
    return this.opts.baseURL + (path.startsWith('/') ? path : '/' + path);
  }

  private async requestJSON<TResp>(
    method: string,
    path: string,
    body: unknown,
    opts: {signal?: AbortSignal},
  ): Promise<TResp> {
    const url = this.url(path);
    let lastErr: unknown = null;
    const attempts = Math.max(1, this.opts.retries + 1);
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        return await this.singleAttemptJSON<TResp>(method, url, body, opts);
      } catch (err) {
        lastErr = err;
        if (!shouldRetry(err) || attempt === attempts - 1) {
          throw err;
        }
        await sleep(Math.min(500 * Math.pow(2, attempt), 4000));
      }
    }
    throw lastErr ?? new Error('unreachable');
  }

  private async singleAttemptJSON<TResp>(
    method: string,
    url: string,
    body: unknown,
    opts: {signal?: AbortSignal},
  ): Promise<TResp> {
    const fetchImpl = this.opts.fetchImpl ?? globalThis.fetch;
    if (!fetchImpl) {
      throw new Error('No fetch implementation available');
    }

    const internal = new AbortController();
    const timer = setTimeout(() => internal.abort(), this.opts.timeoutMs);
    const onUserAbort = () => internal.abort();
    opts.signal?.addEventListener('abort', onUserAbort);

    try {
      const headers: Record<string, string> = {
        'content-type': 'application/json',
        accept: 'application/json',
      };
      const auth = this.opts.authToken?.();
      if (auth) {headers.authorization = auth;}

      const resp = await fetchImpl(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: internal.signal,
      });
      const text = await resp.text();

      if (!resp.ok) {
        const err = parseErrorBody(text);
        throw new CloudError(
          resp.status,
          err?.code ?? 'http_error',
          err?.message ?? `HTTP ${resp.status}`,
        );
      }
      if (!text) {return undefined as unknown as TResp;}
      try {
        return JSON.parse(text) as TResp;
      } catch (e) {
        throw new CloudError(resp.status, 'bad_json_response', String(e));
      }
    } catch (err) {
      if (
        (err as {name?: string}).name === 'AbortError' &&
        !opts.signal?.aborted
      ) {
        throw new CloudTimeoutError();
      }
      throw err;
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onUserAbort);
    }
  }

  private async singleRaw(
    method: string,
    url: string,
    body: string | Uint8Array,
    opts: RawRequestOptions,
    expected: readonly number[],
  ): Promise<void> {
    const fetchImpl = this.opts.fetchImpl ?? globalThis.fetch;
    if (!fetchImpl) {
      throw new Error('No fetch implementation available');
    }

    const internal = new AbortController();
    const timer = setTimeout(() => internal.abort(), this.opts.timeoutMs);
    const onUserAbort = () => internal.abort();
    opts.signal?.addEventListener('abort', onUserAbort);

    try {
      const headers: Record<string, string> = {
        'content-type': opts.contentType ?? 'application/octet-stream',
      };
      const auth = this.opts.authToken?.();
      if (auth) {headers.authorization = auth;}

      const resp = await fetchImpl(url, {
        method,
        headers,
        // body is string | Uint8Array; both are valid for fetch.
        // Avoid the lib.dom BodyInit name (not in our TS lib config).
        body: body as unknown as string,
        signal: internal.signal,
      });

      if (!expected.includes(resp.status)) {
        const text = await resp.text().catch(() => '');
        const err = parseErrorBody(text);
        throw new CloudError(
          resp.status,
          err?.code ?? 'http_error',
          err?.message ?? `HTTP ${resp.status}`,
        );
      }
    } catch (err) {
      if (
        (err as {name?: string}).name === 'AbortError' &&
        !opts.signal?.aborted
      ) {
        throw new CloudTimeoutError();
      }
      throw err;
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onUserAbort);
    }
  }
}

function parseErrorBody(text: string): ErrorBody | null {
  try {
    return ErrorBodySchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

function shouldRetry(err: unknown): boolean {
  if (err instanceof CloudTimeoutError) {return true;}
  if (err instanceof CloudError) {
    return err.status >= 500 && err.status < 600;
  }
  // Network errors (TypeError on fetch).
  if (err instanceof Error && /fetch|network/i.test(err.message)) {return true;}
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
