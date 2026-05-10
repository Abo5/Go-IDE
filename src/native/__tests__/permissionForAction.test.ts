import {permissionForAction} from '../permissionForAction';
import {parseManifest} from '../../core/types/manifest';
import imageToPdf from '../../core/manifests/image_to_pdf.json';
import ocrText from '../../core/manifests/ocr_text.json';
import saveToWorkspace from '../../core/manifests/save_to_workspace.json';
import cloudBuildGo from '../../core/manifests/cloud_build_go.json';

describe('permissionForAction', () => {
  it('image_to_pdf needs images permission', () => {
    expect(permissionForAction(parseManifest(imageToPdf))).toBe('images');
  });

  it('save_to_workspace does not (file/any input)', () => {
    expect(permissionForAction(parseManifest(saveToWorkspace))).toBeNull();
  });

  it('ocr_text does not (file/any input)', () => {
    expect(permissionForAction(parseManifest(ocrText))).toBeNull();
  });

  it('cloud_build_go does not (text input only)', () => {
    expect(permissionForAction(parseManifest(cloudBuildGo))).toBeNull();
  });
});
