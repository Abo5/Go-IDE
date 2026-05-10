/**
 * Smoke tests: each screen mounts inside the full provider stack without
 * throwing. They catch missing providers, broken hooks, or undefined
 * components — a huge class of regressions.
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {harnessForScreen, HarnessOptions} from './harness';
import HomeScreen from '../screens/HomeScreen';
import SettingsScreen from '../screens/SettingsScreen';
import ActionsScreen from '../screens/ActionsScreen';
import ActivityScreen from '../screens/ActivityScreen';
import WorkspaceScreen from '../screens/WorkspaceScreen';
import TerminalScreen from '../screens/TerminalScreen';
import EditorScreen from '../screens/EditorScreen';

function renderScreen(
  Component: React.ComponentType,
  initialParams?: object,
  options: HarnessOptions = {},
): TestRenderer.ReactTestRenderer {
  let renderer: TestRenderer.ReactTestRenderer | null = null;
  act(() => {
    renderer = TestRenderer.create(
      harnessForScreen(Component, initialParams, options),
    );
  });
  if (!renderer) {throw new Error('renderer not created');}
  return renderer;
}

describe('Screen smoke tests', () => {
  it('mounts HomeScreen', () => {
    const r = renderScreen(HomeScreen);
    r.unmount();
  });

  it('mounts SettingsScreen', () => {
    const r = renderScreen(SettingsScreen);
    r.unmount();
  });

  it('mounts ActionsScreen with bundled manifests', () => {
    const r = renderScreen(ActionsScreen);
    r.unmount();
  });

  it('mounts ActivityScreen', () => {
    const r = renderScreen(ActivityScreen);
    r.unmount();
  });

  it('mounts WorkspaceScreen (no active workspace renders empty state)', () => {
    const r = renderScreen(WorkspaceScreen);
    r.unmount();
  });

  it('mounts TerminalScreen with no active workspace', () => {
    const r = renderScreen(TerminalScreen);
    r.unmount();
  });

  it('mounts TerminalScreen with active workspace', () => {
    const r = renderScreen(TerminalScreen, undefined, {
      withSeedFile: {
        workspaceID: 'ws-seed',
        path: 'main.go',
        content: 'package main',
      },
    });
    r.unmount();
  });

  it('mounts EditorScreen on a seeded workspace file', () => {
    const r = renderScreen(
      EditorScreen,
      {workspaceID: 'ws-seed', filePath: 'main.go'},
      {
        withSeedFile: {
          workspaceID: 'ws-seed',
          path: 'main.go',
          content: 'package main\nfunc main() {}',
        },
      },
    );
    r.unmount();
  });

  it('EditorScreen handles a missing file gracefully', () => {
    const r = renderScreen(EditorScreen, {
      workspaceID: 'ws-missing',
      filePath: 'no-such.go',
    });
    r.unmount();
  });
});
