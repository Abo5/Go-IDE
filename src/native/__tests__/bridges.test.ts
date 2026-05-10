import {NativeBridgeMissingError, requireBridge} from '../index';
import {NativeBridges} from '../types';

describe('requireBridge', () => {
  it('returns the bridge when present', () => {
    const fake = {} as NativeBridges['terminal'];
    const bridges: NativeBridges = {terminal: fake, actions: null, files: null, widget: null};
    expect(requireBridge(bridges, 'terminal')).toBe(fake);
  });

  it('throws NativeBridgeMissingError when absent', () => {
    const bridges: NativeBridges = {terminal: null, actions: null, files: null, widget: null};
    expect(() => requireBridge(bridges, 'actions')).toThrow(
      NativeBridgeMissingError,
    );
  });

  it('the error names the missing bridge', () => {
    const bridges: NativeBridges = {terminal: null, actions: null, files: null, widget: null};
    try {
      requireBridge(bridges, 'files');
      fail('expected throw');
    } catch (err) {
      expect(err).toBeInstanceOf(NativeBridgeMissingError);
      expect((err as NativeBridgeMissingError).bridge).toBe('files');
    }
  });
});
