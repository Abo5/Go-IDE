import {parseManifest, ManifestValidationError} from '../types/manifest';
import {BUNDLED_MANIFESTS} from '../manifests';

describe('parseManifest', () => {
  const validManifest = {
    id: 'com.example.actions.test',
    version: '1.0.0',
    displayName: {en: 'Test'},
    category: 'utility',
    inputs: [{name: 'in', type: 'text', multiple: false, required: true}],
    outputs: [{name: 'out', type: 'text'}],
    capabilities: ['read.workspace'],
    handler: 'native.test',
  };

  it('accepts a valid manifest', () => {
    const m = parseManifest(validManifest);
    expect(m.id).toBe('com.example.actions.test');
    expect(m.version).toBe('1.0.0');
    expect(m.handler).toBe('native.test');
  });

  it('rejects a manifest with bad id format', () => {
    expect(() =>
      parseManifest({...validManifest, id: 'BadID'}),
    ).toThrow(ManifestValidationError);
  });

  it('rejects a manifest with non-semver version', () => {
    expect(() =>
      parseManifest({...validManifest, version: '1.0'}),
    ).toThrow(ManifestValidationError);
  });

  it('rejects a manifest missing outputs', () => {
    expect(() =>
      parseManifest({...validManifest, outputs: []}),
    ).toThrow(ManifestValidationError);
  });

  it('rejects a manifest with unknown capability', () => {
    expect(() =>
      parseManifest({...validManifest, capabilities: ['root.everything']}),
    ).toThrow(ManifestValidationError);
  });

  it('rejects a manifest with extra unknown fields (strict mode)', () => {
    expect(() =>
      parseManifest({...validManifest, sneaky: 'no'}),
    ).toThrow(ManifestValidationError);
  });

});

describe('Bundled manifests', () => {
  BUNDLED_MANIFESTS.forEach((raw, i) => {
    it(`bundled manifest #${i} parses cleanly`, () => {
      expect(() => parseManifest(raw)).not.toThrow();
    });
  });
});
