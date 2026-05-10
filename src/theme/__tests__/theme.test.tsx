import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {ThemeProvider, useTheme, useThemeControls} from '../ThemeContext';
import {THEMES} from '../tokens';

function Probe(props: {
  onResolve: (t: ReturnType<typeof useTheme>, c: ReturnType<typeof useThemeControls>) => void;
}): React.JSX.Element {
  const theme = useTheme();
  const controls = useThemeControls();
  React.useEffect(() => {
    props.onResolve(theme, controls);
  }, [theme, controls, props]);
  return null as unknown as React.JSX.Element;
}

describe('ThemeProvider', () => {
  it('provides the light theme by default', () => {
    let captured: ReturnType<typeof useTheme> | null = null;
    act(() => {
      TestRenderer.create(
        <ThemeProvider>
          <Probe onResolve={t => (captured = t)} />
        </ThemeProvider>,
      );
    });
    expect(captured).not.toBeNull();
    expect(captured!.name).toBe('light');
    expect(captured!.colors.background).toBe(THEMES.light.colors.background);
  });

  it('respects initial theme', () => {
    let name = '';
    act(() => {
      TestRenderer.create(
        <ThemeProvider initial="dark">
          <Probe onResolve={t => (name = t.name)} />
        </ThemeProvider>,
      );
    });
    expect(name).toBe('dark');
  });

  it('toggleTheme flips between themes', () => {
    const seen: string[] = [];
    let toggle: (() => void) | null = null;
    act(() => {
      TestRenderer.create(
        <ThemeProvider>
          <Probe onResolve={(t, c) => { seen.push(t.name); toggle = c.toggleTheme; }} />
        </ThemeProvider>,
      );
    });
    expect(seen[seen.length - 1]).toBe('light');
    act(() => { toggle?.(); });
    expect(seen[seen.length - 1]).toBe('dark');
    act(() => { toggle?.(); });
    expect(seen[seen.length - 1]).toBe('light');
  });

  it('all themes share the same spacing/radius/type so layout is stable', () => {
    expect(THEMES.light.spacing).toEqual(THEMES.dark.spacing);
    expect(THEMES.light.radius).toEqual(THEMES.dark.radius);
    expect(THEMES.light.type).toEqual(THEMES.dark.type);
  });
});
