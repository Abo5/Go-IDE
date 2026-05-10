/**
 * Bundled workflows. JSON shape matches `WorkflowDefinitionSchema`.
 * Statically imported so the bundler can inline. New workflows:
 *   - drop a .json file here
 *   - add it to BUNDLED_WORKFLOWS below
 *   - update bootstrap.test.ts parity check (every step's actionID must
 *     exist in BUNDLED_MANIFESTS)
 */
import scanToSearchablePDF from './scan_to_searchable_pdf.json';
import extractAndSaveText from './extract_and_save_text.json';

export const BUNDLED_WORKFLOWS: readonly unknown[] = [
  scanToSearchablePDF,
  extractAndSaveText,
];
