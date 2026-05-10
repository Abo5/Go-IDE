import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {SharedFilesProvider, useSharedFileResolver} from '../SharedFilesContext';
import {InMemorySharedFileResolver} from '../InMemorySharedFileResolver';
import {SharedFileResolver} from '../types';

function Probe(props: {onReady: (r: SharedFileResolver) => void}): React.JSX.Element {
  const r = useSharedFileResolver();
  React.useEffect(() => props.onReady(r), [r, props]);
  return null as unknown as React.JSX.Element;
}

describe('SharedFilesProvider', () => {
  it('provides the supplied resolver', () => {
    const r = new InMemorySharedFileResolver();
    let captured: SharedFileResolver | null = null;
    act(() => {
      TestRenderer.create(
        <SharedFilesProvider resolver={r}>
          <Probe onReady={x => (captured = x)} />
        </SharedFilesProvider>,
      );
    });
    expect(captured).toBe(r);
  });

  it('throws clearly outside the provider', () => {
    function Bad(): React.JSX.Element {
      useSharedFileResolver();
      return null as unknown as React.JSX.Element;
    }
    const orig = console.error;
    console.error = () => {};
    try {
      expect(() =>
        act(() => {
          TestRenderer.create(<Bad />);
        }),
      ).toThrow(/SharedFilesProvider/);
    } finally {
      console.error = orig;
    }
  });

  it('falls back to a default in-memory resolver when none provided', () => {
    let captured: SharedFileResolver | null = null;
    act(() => {
      TestRenderer.create(
        <SharedFilesProvider>
          <Probe onReady={r => (captured = r)} />
        </SharedFilesProvider>,
      );
    });
    expect(captured).not.toBeNull();
    expect(captured).toBeInstanceOf(InMemorySharedFileResolver);
  });
});
