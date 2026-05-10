/**
 * Unit tests for the offset-clamping helper that backs the editor
 * outline's tap-to-jump. The full UI integration is covered by
 * EditorScreen.test.tsx; this is the pure-function fast path.
 */
import {clampOffset} from '../EditorScreen';

describe('clampOffset', () => {
  it('passes through valid offsets', () => {
    expect(clampOffset(0, 100)).toBe(0);
    expect(clampOffset(50, 100)).toBe(50);
    expect(clampOffset(100, 100)).toBe(100);
  });

  it('clamps past-the-end offsets to the length', () => {
    expect(clampOffset(150, 100)).toBe(100);
    expect(clampOffset(1, 0)).toBe(0);
  });

  it('clamps negatives to zero', () => {
    expect(clampOffset(-1, 100)).toBe(0);
    expect(clampOffset(-9999, 100)).toBe(0);
  });

  it('rejects NaN / Infinity safely', () => {
    expect(clampOffset(Number.NaN, 100)).toBe(0);
    expect(clampOffset(Number.POSITIVE_INFINITY, 100)).toBe(0);
  });

  it('floors fractional offsets', () => {
    expect(clampOffset(3.7, 100)).toBe(3);
  });
});
