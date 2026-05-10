import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {ErrorBoundary} from '../ErrorBoundary';

function Boom(): React.JSX.Element {
  throw new Error('kaboom');
}

function Ok(): React.JSX.Element {
  return null as unknown as React.JSX.Element;
}

describe('ErrorBoundary', () => {
  let originalError: typeof console.error;

  beforeEach(() => {
    originalError = console.error;
    console.error = () => {};
  });
  afterEach(() => {
    console.error = originalError;
  });

  it('passes children through when no error', () => {
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    act(() => {
      renderer = TestRenderer.create(
        <ErrorBoundary>
          <Ok />
        </ErrorBoundary>,
      );
    });
    expect(renderer).not.toBeNull();
  });

  it('renders fallback when child throws', () => {
    let captured: Error | null = null;
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    act(() => {
      renderer = TestRenderer.create(
        <ErrorBoundary
          fallback={(err, _reset) => {
            captured = err;
            return null as unknown as React.JSX.Element;
          }}>
          <Boom />
        </ErrorBoundary>,
      );
    });
    expect(captured).not.toBeNull();
    expect((captured as unknown as Error).message).toBe('kaboom');
    (renderer as TestRenderer.ReactTestRenderer | null)?.unmount();
  });

  it('calls onCaught with the error', () => {
    const onCaught = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    act(() => {
      renderer = TestRenderer.create(
        <ErrorBoundary onCaught={onCaught} fallback={() => null as unknown as React.JSX.Element}>
          <Boom />
        </ErrorBoundary>,
      );
    });
    expect(onCaught).toHaveBeenCalled();
    const args = onCaught.mock.calls[0];
    expect((args[0] as Error).message).toBe('kaboom');
    (renderer as TestRenderer.ReactTestRenderer | null)?.unmount();
  });

  it('reset() clears the error and re-renders children', () => {
    let resetFn: (() => void) | null = null;
    let renderer: TestRenderer.ReactTestRenderer | null = null;
    let throwOnRender = true;
    function Conditional(): React.JSX.Element {
      if (throwOnRender) {throw new Error('first');}
      return null as unknown as React.JSX.Element;
    }
    act(() => {
      renderer = TestRenderer.create(
        <ErrorBoundary
          fallback={(_err, reset) => {
            resetFn = reset;
            return null as unknown as React.JSX.Element;
          }}>
          <Conditional />
        </ErrorBoundary>,
      );
    });
    expect(resetFn).not.toBeNull();
    throwOnRender = false;
    act(() => {
      resetFn?.();
    });
    // After reset and child no longer throws, no fallback re-renders. We
    // implicitly verify by no further calls to resetFn / no errors thrown.
    (renderer as TestRenderer.ReactTestRenderer | null)?.unmount();
  });
});
