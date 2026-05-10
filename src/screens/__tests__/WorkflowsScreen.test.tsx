/**
 * Smoke + integration test for WorkflowsScreen.
 * Mounts the full provider stack with the bundled workflows + stub
 * handlers, then verifies a workflow runs end-to-end through the engine.
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {harnessForScreen} from '../../__tests__/harness';
import WorkflowsScreen from '../WorkflowsScreen';
import {bootstrap} from '../../core/bootstrap';
import {WorkflowEngine} from '../../core/workflowEngine';

describe('WorkflowsScreen', () => {
  it('mounts without throwing inside the full provider stack', () => {
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    act(() => {
      renderer = TestRenderer.create(harnessForScreen(WorkflowsScreen));
    });
    (renderer as TestRenderer.ReactTestRenderer | null)?.unmount();
  });

  it('shows one button per bundled workflow', () => {
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    act(() => {
      renderer = TestRenderer.create(harnessForScreen(WorkflowsScreen));
    });
    const r = renderer as unknown as TestRenderer.ReactTestRenderer;
    const buttons = r.root.findAllByProps({accessibilityRole: 'button'});
    // 2 bundled workflows ship; back-button might also appear, so >= 2.
    expect(buttons.length).toBeGreaterThanOrEqual(2);
    r.unmount();
  });
});

describe('Bundled workflow execution', () => {
  it('runs scan_to_searchable_pdf end-to-end through stub handlers', async () => {
    const {registry, workflows} = bootstrap();
    const engine = new WorkflowEngine(registry);

    const stubImage = {
      id: 'fp1', path: '/tmp/a.png', mime: 'image/png',
      sizeBytes: 1, displayName: 'a.png', stagedAt: 1,
    };

    const wf = workflows.get('wf.scan_to_searchable_pdf');
    const result = await engine.run(wf, {
      inputs: {images: [stubImage]},
    });
    expect(result.stepOutputs).toHaveLength(2);
    // The save_to_workspace stub returns `savedFile` keyed output.
    expect(result.finalOutputs.savedFile).toBeDefined();
  });
});
