/**
 * Bundled action manifests. These are statically imported so the bundler
 * can inline them. New manifests are added here and via ActionRegistry
 * registration in the app bootstrap.
 */
import imageToPDF from './image_to_pdf.json';
import ocrText from './ocr_text.json';
import saveToWorkspace from './save_to_workspace.json';
import cloudBuildGo from './cloud_build_go.json';

export const BUNDLED_MANIFESTS: readonly unknown[] = [
  imageToPDF,
  ocrText,
  saveToWorkspace,
  cloudBuildGo,
];
