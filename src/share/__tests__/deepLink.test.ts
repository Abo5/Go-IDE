import {makeShareLink, makeWorkspaceLink, parseDeepLink} from '../deepLink';

describe('parseDeepLink', () => {
  it('parses share links', () => {
    const link = parseDeepLink('codex://share?token=abc');
    expect(link.kind).toBe('share');
    if (link.kind === 'share') {expect(link.token).toBe('abc');}
  });

  it('parses workspace links', () => {
    const link = parseDeepLink('codex://workspace?id=ws_42');
    expect(link.kind).toBe('workspace');
    if (link.kind === 'workspace') {expect(link.workspaceID).toBe('ws_42');}
  });

  it('returns unknown for unsupported scheme', () => {
    expect(parseDeepLink('https://share?token=x').kind).toBe('unknown');
  });

  it('returns unknown for missing token/id', () => {
    expect(parseDeepLink('codex://share').kind).toBe('unknown');
    expect(parseDeepLink('codex://workspace').kind).toBe('unknown');
  });

  it('round-trips share links', () => {
    expect(parseDeepLink(makeShareLink('xyz'))).toEqual({
      kind: 'share',
      token: 'xyz',
    });
  });

  it('round-trips workspace links', () => {
    expect(parseDeepLink(makeWorkspaceLink('ws_1'))).toEqual({
      kind: 'workspace',
      workspaceID: 'ws_1',
    });
  });

  it('encodes special characters in tokens', () => {
    const link = makeShareLink('abc def');
    expect(parseDeepLink(link)).toEqual({kind: 'share', token: 'abc def'});
  });
});
