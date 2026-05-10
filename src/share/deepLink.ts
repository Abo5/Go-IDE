/**
 * Parses Codex deep links. Format:
 *   codex://share?token=<id>
 *   codex://workspace?id=<workspaceID>
 *
 * Future routes are added here so the route table stays in one place.
 */
export type DeepLink =
  | {kind: 'share'; token: string}
  | {kind: 'workspace'; workspaceID: string}
  | {kind: 'unknown'; raw: string};

export function parseDeepLink(url: string): DeepLink {
  if (!url) {return {kind: 'unknown', raw: url};}
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return {kind: 'unknown', raw: url};
  }
  if (parsed.protocol !== 'codex:') {
    return {kind: 'unknown', raw: url};
  }
  // URL parser puts the host in `hostname` for `codex://share?...`.
  const route = parsed.hostname || parsed.pathname.replace(/^\/+/, '');
  switch (route) {
    case 'share': {
      const token = parsed.searchParams.get('token') ?? '';
      if (!token) {return {kind: 'unknown', raw: url};}
      return {kind: 'share', token};
    }
    case 'workspace': {
      const id = parsed.searchParams.get('id') ?? '';
      if (!id) {return {kind: 'unknown', raw: url};}
      return {kind: 'workspace', workspaceID: id};
    }
    default:
      return {kind: 'unknown', raw: url};
  }
}

export function makeShareLink(token: string): string {
  return `codex://share?token=${encodeURIComponent(token)}`;
}

export function makeWorkspaceLink(id: string): string {
  return `codex://workspace?id=${encodeURIComponent(id)}`;
}
