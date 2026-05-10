/**
 * useWidgetSync tests. We mock the bridge surface and drive the hook
 * via react-test-renderer so the same effect lifecycle runs as in the
 * real app.
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Platform} from 'react-native';
import {useWidgetSync} from '../widgetSync';
import {Workspace} from '../../workspace/types';
import * as bridges from '../index';

const wsA: Workspace = {
  id: 'a',
  name: 'Alpha',
  createdAt: 1,
  updatedAt: 1,
  metadata: {},
};
const wsB: Workspace = {
  id: 'b',
  name: 'Beta',
  createdAt: 2,
  updatedAt: 2,
  metadata: {},
};

const originalOS = Platform.OS;

afterEach(() => {
  Object.defineProperty(Platform, 'OS', {value: originalOS, configurable: true});
  jest.restoreAllMocks();
});

function setOS(os: 'ios' | 'android' | 'web'): void {
  Object.defineProperty(Platform, 'OS', {value: os, configurable: true});
}

interface FakeWidget {
  updateRecentWorkspace: jest.Mock;
  clearRecentWorkspace: jest.Mock;
}

function fakeWidget(): FakeWidget {
  return {
    updateRecentWorkspace: jest.fn().mockResolvedValue(undefined),
    clearRecentWorkspace: jest.fn().mockResolvedValue(undefined),
  };
}

function Probe(props: {
  active: Workspace | null;
  all: readonly Workspace[];
}): React.JSX.Element {
  useWidgetSync(props.active, props.all);
  return null as unknown as React.JSX.Element;
}

describe('useWidgetSync', () => {
  it('is a no-op on iOS', () => {
    setOS('ios');
    const w = fakeWidget();
    jest.spyOn(bridges, 'getNativeBridges').mockReturnValue({
      terminal: null,
      actions: null,
      files: null,
      widget: w as never,
    });
    act(() => {
      TestRenderer.create(<Probe active={wsA} all={[wsA]} />);
    });
    expect(w.updateRecentWorkspace).not.toHaveBeenCalled();
  });

  it('pushes the active workspace on Android', () => {
    setOS('android');
    const w = fakeWidget();
    jest.spyOn(bridges, 'getNativeBridges').mockReturnValue({
      terminal: null,
      actions: null,
      files: null,
      widget: w as never,
    });
    act(() => {
      TestRenderer.create(<Probe active={wsA} all={[wsA]} />);
    });
    expect(w.updateRecentWorkspace).toHaveBeenCalledWith('a', 'Alpha');
  });

  it('falls back to most-recent workspace when active is null', () => {
    setOS('android');
    const w = fakeWidget();
    jest.spyOn(bridges, 'getNativeBridges').mockReturnValue({
      terminal: null,
      actions: null,
      files: null,
      widget: w as never,
    });
    act(() => {
      TestRenderer.create(<Probe active={null} all={[wsB, wsA]} />);
    });
    expect(w.updateRecentWorkspace).toHaveBeenCalledWith('b', 'Beta');
  });

  it('clears the widget when no workspaces exist', () => {
    setOS('android');
    const w = fakeWidget();
    jest.spyOn(bridges, 'getNativeBridges').mockReturnValue({
      terminal: null,
      actions: null,
      files: null,
      widget: w as never,
    });
    act(() => {
      TestRenderer.create(<Probe active={null} all={[]} />);
    });
    expect(w.clearRecentWorkspace).toHaveBeenCalled();
  });

  it('does nothing when the widget bridge is absent', () => {
    setOS('android');
    jest.spyOn(bridges, 'getNativeBridges').mockReturnValue({
      terminal: null,
      actions: null,
      files: null,
      widget: null,
    });
    act(() => {
      TestRenderer.create(<Probe active={wsA} all={[wsA]} />);
    });
  });
});
