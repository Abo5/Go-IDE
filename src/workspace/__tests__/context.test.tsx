import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {WorkspaceProvider, useWorkspaceStore, useWorkspaces} from '../react';
import {WorkspaceStore} from '../store';

function Probe(props: {
  onReady: (store: WorkspaceStore, count: number) => void;
}): React.JSX.Element {
  const store = useWorkspaceStore();
  const list = useWorkspaces();
  React.useEffect(() => {
    props.onReady(store, list.length);
  }, [store, list.length, props]);
  return null as unknown as React.JSX.Element;
}

describe('WorkspaceProvider', () => {
  it('provides a store to descendants', () => {
    const store = new WorkspaceStore();
    let captured: WorkspaceStore | null = null;
    act(() => {
      TestRenderer.create(
        <WorkspaceProvider store={store}>
          <Probe onReady={s => (captured = s)} />
        </WorkspaceProvider>,
      );
    });
    expect(captured).toBe(store);
  });

  it('useWorkspaces reflects creates after reload', async () => {
    const store = new WorkspaceStore();
    await store.createWorkspace({id: 'a', name: 'Alpha'});
    let count = -1;
    act(() => {
      TestRenderer.create(
        <WorkspaceProvider store={store}>
          <Probe onReady={(_, c) => (count = c)} />
        </WorkspaceProvider>,
      );
    });
    expect(count).toBe(1);
  });

  it('throws clearly outside the provider', () => {
    function Bad(): React.JSX.Element {
      useWorkspaceStore();
      return null as unknown as React.JSX.Element;
    }
    const originalError = console.error;
    console.error = () => {};
    try {
      expect(() =>
        act(() => {
          TestRenderer.create(<Bad />);
        }),
      ).toThrow(/WorkspaceProvider/);
    } finally {
      console.error = originalError;
    }
  });
});
