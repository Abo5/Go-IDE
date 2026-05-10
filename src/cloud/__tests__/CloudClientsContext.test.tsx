import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {
  CloudClientsProvider,
  useCloudClients,
  CloudClients,
} from '../CloudClientsContext';

function Probe(props: {onResolve: (c: CloudClients) => void}): React.JSX.Element {
  const c = useCloudClients();
  React.useEffect(() => props.onResolve(c), [c, props]);
  return null as unknown as React.JSX.Element;
}

describe('CloudClientsProvider', () => {
  it('returns null clients when URLs are empty', () => {
    let captured: CloudClients | null = null;
    act(() => {
      TestRenderer.create(
        <CloudClientsProvider
          config={{moduleResolverURL: '', buildURL: '', lspURL: ''}}>
          <Probe onResolve={c => (captured = c)} />
        </CloudClientsProvider>,
      );
    });
    expect(captured).not.toBeNull();
    const c = captured as unknown as CloudClients;
    expect(c.moduleResolver).toBeNull();
    expect(c.build).toBeNull();
    expect(c.lsp).toBeNull();
  });

  it('builds clients when URLs are configured', () => {
    let captured: CloudClients | null = null;
    act(() => {
      TestRenderer.create(
        <CloudClientsProvider
          config={{
            moduleResolverURL: 'https://m.test',
            buildURL: 'https://b.test',
            lspURL: 'wss://l.test',
          }}>
          <Probe onResolve={c => (captured = c)} />
        </CloudClientsProvider>,
      );
    });
    const c = captured as unknown as CloudClients;
    expect(c.moduleResolver).not.toBeNull();
    expect(c.build).not.toBeNull();
    expect(c.lsp).not.toBeNull();
  });

  it('respects test overrides', () => {
    const fakeBuild = {} as CloudClients['build'];
    let captured: CloudClients | null = null;
    act(() => {
      TestRenderer.create(
        <CloudClientsProvider
          config={{moduleResolverURL: '', buildURL: '', lspURL: ''}}
          override={{build: fakeBuild}}>
          <Probe onResolve={c => (captured = c)} />
        </CloudClientsProvider>,
      );
    });
    const c = captured as unknown as CloudClients;
    expect(c.build).toBe(fakeBuild);
  });

  it('throws clearly when used outside provider', () => {
    function Bad(): React.JSX.Element {
      useCloudClients();
      return null as unknown as React.JSX.Element;
    }
    const orig = console.error;
    console.error = () => {};
    try {
      expect(() =>
        act(() => {
          TestRenderer.create(<Bad />);
        }),
      ).toThrow(/CloudClientsProvider/);
    } finally {
      console.error = orig;
    }
  });
});
