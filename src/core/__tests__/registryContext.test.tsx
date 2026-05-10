import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {RegistryProvider, useRegistry, useActions} from '../react';
import {ActionRegistry} from '../actionRegistry';

function Probe({onReady}: {onReady: (r: ActionRegistry, count: number) => void}): React.JSX.Element {
  const registry = useRegistry();
  const actions = useActions();
  React.useEffect(() => {
    onReady(registry, actions.length);
  }, [registry, actions.length, onReady]);
  return null as unknown as React.JSX.Element;
}

describe('RegistryProvider + hooks', () => {
  it('useRegistry returns the registry passed in', () => {
    const registry = new ActionRegistry();
    const seen: ActionRegistry[] = [];
    act(() => {
      TestRenderer.create(
        <RegistryProvider registry={registry}>
          <Probe onReady={r => seen.push(r)} />
        </RegistryProvider>,
      );
    });
    expect(seen[0]).toBe(registry);
  });

  it('useActions returns bundled manifests after bootstrap', () => {
    let count = -1;
    act(() => {
      TestRenderer.create(
        <RegistryProvider>
          <Probe onReady={(_r, c) => (count = c)} />
        </RegistryProvider>,
      );
    });
    expect(count).toBeGreaterThan(0);
  });

  it('useRegistry throws when used outside provider', () => {
    function BadComponent(): React.JSX.Element {
      useRegistry();
      return null as unknown as React.JSX.Element;
    }
    // Suppress React's error boundary console output.
    const originalError = console.error;
    console.error = () => {};
    try {
      expect(() =>
        act(() => {
          TestRenderer.create(<BadComponent />);
        }),
      ).toThrow(/RegistryProvider/);
    } finally {
      console.error = originalError;
    }
  });
});
