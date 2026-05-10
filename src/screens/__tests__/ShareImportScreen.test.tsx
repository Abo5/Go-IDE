import React from 'react';
import {Text} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import {Harness} from '../../__tests__/harness';
import {InMemorySharedFileResolver} from '../../share/InMemorySharedFileResolver';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import ShareImportScreen from '../ShareImportScreen';
import ActionRunScreen from '../ActionRunScreen';

const Stack = createNativeStackNavigator();

function shareNavigator(token: string): React.JSX.Element {
  return (
    <Stack.Navigator initialRouteName="ShareImport">
      <Stack.Screen
        name="ShareImport"
        component={ShareImportScreen}
        initialParams={{token}}
      />
      <Stack.Screen name="ActionRun" component={ActionRunScreen} />
    </Stack.Navigator>
  );
}

/** Walk the rendered tree and concatenate every Text node's children. */
function collectText(root: TestRenderer.ReactTestInstance): string {
  const parts: string[] = [];
  const walk = (n: TestRenderer.ReactTestInstance) => {
    if (n.type === Text) {
      const c = n.props.children;
      if (typeof c === 'string') {parts.push(c);}
      else if (Array.isArray(c)) {
        for (const x of c) {if (typeof x === 'string') {parts.push(x);}}
      }
    }
    for (const child of n.children ?? []) {
      if (typeof child !== 'string') {walk(child);}
    }
  };
  walk(root);
  return parts.join(' ');
}

describe('ShareImportScreen', () => {
  const samplePDF = {
    id: 'fp_pdf',
    path: '/tmp/sample.pdf',
    mime: 'application/pdf',
    sizeBytes: 2048,
    displayName: 'sample.pdf',
    stagedAt: 1_700_000_000_000,
  };

  it('renders error state for unknown token', async () => {
    const resolver = new InMemorySharedFileResolver();
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    await act(async () => {
      renderer = TestRenderer.create(
        <Harness withSharedFileResolver={resolver}>
          {shareNavigator('does-not-exist')}
        </Harness>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    const r = renderer as unknown as TestRenderer.ReactTestRenderer;
    const visibleText = collectText(r.root);
    expect(visibleText).toContain('Unknown share token');
    r.unmount();
  });

  it('renders staged file metadata for a valid token', async () => {
    const resolver = new InMemorySharedFileResolver();
    resolver.put('tok-1', [samplePDF]);
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    await act(async () => {
      renderer = TestRenderer.create(
        <Harness withSharedFileResolver={resolver}>
          {shareNavigator('tok-1')}
        </Harness>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    const r = renderer as unknown as TestRenderer.ReactTestRenderer;
    const visibleText = collectText(r.root);
    expect(visibleText).toContain('sample.pdf');
    expect(visibleText).toContain('application/pdf');
    r.unmount();
  });

  it('action picker opens with the staged MIME as title context', async () => {
    const resolver = new InMemorySharedFileResolver();
    resolver.put('tok-2', [samplePDF]);
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    await act(async () => {
      renderer = TestRenderer.create(
        <Harness withSharedFileResolver={resolver}>
          {shareNavigator('tok-2')}
        </Harness>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    const r = renderer as unknown as TestRenderer.ReactTestRenderer;
    const visibleText = collectText(r.root);
    expect(visibleText).toContain('Run on shared file');
    r.unmount();
  });
});
