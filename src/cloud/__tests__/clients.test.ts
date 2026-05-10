import {HttpClient, CloudError, CloudTimeoutError} from '../httpClient';
import {ModuleResolverClient} from '../moduleResolverClient';
import {BuildClient} from '../buildClient';
import {ResolveResponse, BuildResponse} from '../types';

type FetchSignature = typeof fetch;

interface MockResponse {
  ok: boolean;
  status: number;
  body: string | object;
}

function mockFetch(
  responses: MockResponse[] | ((url: string, init?: RequestInit) => MockResponse | Promise<MockResponse>),
): {fn: FetchSignature; calls: Array<{url: string; init?: RequestInit}>} {
  const calls: Array<{url: string; init?: RequestInit}> = [];
  let idx = 0;
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : (input as URL).toString();
    calls.push({url, init});
    const r =
      typeof responses === 'function'
        ? await responses(url, init)
        : responses[idx++];
    if (!r) {throw new Error(`mockFetch: out of responses for ${url}`);}
    const text =
      typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
    return {
      ok: r.ok,
      status: r.status,
      text: async () => text,
    } as Response;
  }) as unknown as FetchSignature;
  return {fn, calls};
}

describe('HttpClient', () => {
  it('serializes JSON requests and parses responses', async () => {
    const {fn, calls} = mockFetch([
      {ok: true, status: 200, body: {hello: 'world'}},
    ]);
    const http = new HttpClient({baseURL: 'http://x', fetchImpl: fn, retries: 0});
    const resp = await http.postJSON<{a: number}, {hello: string}>('/echo', {a: 1});
    expect(resp.hello).toBe('world');
    expect(calls[0].url).toBe('http://x/echo');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({a: 1});
  });

  it('throws CloudError on 4xx with structured body', async () => {
    const {fn} = mockFetch([
      {ok: false, status: 400, body: {code: 'bad_input', message: 'nope'}},
    ]);
    const http = new HttpClient({baseURL: 'http://x', fetchImpl: fn, retries: 0});
    await expect(http.postJSON('/x', {})).rejects.toMatchObject({
      name: 'CloudError',
      status: 400,
      code: 'bad_input',
    });
  });

  it('retries 5xx responses', async () => {
    const {fn, calls} = mockFetch([
      {ok: false, status: 503, body: {code: 'down', message: 'try later'}},
      {ok: true, status: 200, body: {ok: true}},
    ]);
    const http = new HttpClient({baseURL: 'http://x', fetchImpl: fn, retries: 1});
    await expect(http.postJSON('/x', {})).resolves.toEqual({ok: true});
    expect(calls).toHaveLength(2);
  });

  it('does not retry 4xx', async () => {
    const {fn, calls} = mockFetch([
      {ok: false, status: 400, body: {code: 'bad', message: 'no'}},
      {ok: true, status: 200, body: {}},
    ]);
    const http = new HttpClient({baseURL: 'http://x', fetchImpl: fn, retries: 3});
    await expect(http.postJSON('/x', {})).rejects.toBeInstanceOf(CloudError);
    expect(calls).toHaveLength(1);
  });

  it('attaches authorization header from authToken()', async () => {
    const {fn, calls} = mockFetch([{ok: true, status: 200, body: {}}]);
    const http = new HttpClient({
      baseURL: 'http://x',
      fetchImpl: fn,
      retries: 0,
      authToken: () => 'Bearer abc',
    });
    await http.postJSON('/x', {});
    expect((calls[0].init?.headers as Record<string, string>).authorization).toBe(
      'Bearer abc',
    );
  });
});

describe('ModuleResolverClient', () => {
  it('resolves a module', async () => {
    const fakeResp: ResolveResponse = {
      module: 'github.com/foo/bar',
      version: 'v1.2.3',
      goMod: 'module github.com/foo/bar\n\ngo 1.22\n',
      goSum: '',
      sizeBytes: 0,
      dependencies: [],
      advisories: [],
      resolvedAt: 1700000000,
    };
    const {fn, calls} = mockFetch([{ok: true, status: 200, body: fakeResp}]);
    const http = new HttpClient({baseURL: 'http://x', fetchImpl: fn, retries: 0});
    const client = new ModuleResolverClient(http);
    const resp = await client.resolve({
      workspaceId: 'ws-1',
      module: 'github.com/foo/bar',
      version: 'v1.2.3',
    });
    expect(resp.module).toBe('github.com/foo/bar');
    expect(calls[0].url).toBe('http://x/v1/modules/resolve');
  });

  it('rejects malformed responses', async () => {
    const {fn} = mockFetch([{ok: true, status: 200, body: {wrong: 'shape'}}]);
    const http = new HttpClient({baseURL: 'http://x', fetchImpl: fn, retries: 0});
    const client = new ModuleResolverClient(http);
    await expect(
      client.resolve({workspaceId: 'ws', module: 'm', version: 'v1.0.0'}),
    ).rejects.toThrow();
  });
});

describe('BuildClient', () => {
  it('runs a build request', async () => {
    const fakeResp: BuildResponse = {
      exitCode: 0,
      stdout: 'ok\n',
      stderr: '',
      durationMs: 42,
    };
    const {fn, calls} = mockFetch([{ok: true, status: 200, body: fakeResp}]);
    const http = new HttpClient({baseURL: 'http://x', fetchImpl: fn, retries: 0});
    const client = new BuildClient(http);
    const resp = await client.run({
      workspaceId: 'ws-1',
      snapshotKey: 'snap-1',
      command: 'build',
    });
    expect(resp.exitCode).toBe(0);
    expect(resp.durationMs).toBe(42);
    expect(calls[0].url).toBe('http://x/v1/build');
  });

  it('reports unhealthy on 503', async () => {
    const {fn} = mockFetch([
      {ok: false, status: 503, body: {code: 'down', message: 'no'}},
    ]);
    const http = new HttpClient({baseURL: 'http://x', fetchImpl: fn, retries: 0});
    const client = new BuildClient(http);
    expect(await client.health()).toBe(false);
  });
});

describe('CloudTimeoutError', () => {
  it('fires when fetch is aborted by internal timeout', async () => {
    const fn = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      // Simulate hanging fetch that respects the abort signal.
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err: Error & {name: string} = Object.assign(
            new Error('aborted'),
            {name: 'AbortError'},
          );
          reject(err);
        });
      });
    }) as unknown as FetchSignature;
    const http = new HttpClient({
      baseURL: 'http://x',
      fetchImpl: fn,
      timeoutMs: 5,
      retries: 0,
    });
    await expect(http.postJSON('/x', {})).rejects.toBeInstanceOf(CloudTimeoutError);
  });
});
