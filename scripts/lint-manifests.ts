/**
 * CLI: validate every bundled manifest + workflow against its zod schema
 * and emit JSON Schemas for external tooling.
 *
 * Usage:
 *   npm run manifest:lint        # validate only
 *   npm run manifest:lint -- --emit  # also write schemas to docs/schemas/
 *
 * Exit codes:
 *   0  everything valid
 *   1  validation failure
 */
import * as fs from 'fs';
import * as path from 'path';
import {zodToJsonSchema} from 'zod-to-json-schema';
import {ActionManifestSchema} from '../src/core/types/manifest';
import {WorkflowDefinitionSchema} from '../src/core/types/workflow';

const REPO = path.resolve(__dirname, '..');
const MANIFEST_DIR = path.join(REPO, 'src/core/manifests');
const WORKFLOW_DIR = path.join(REPO, 'src/core/workflows');
const SCHEMA_OUT = path.join(REPO, 'docs/schemas');

function readJSONFiles(dir: string): {file: string; raw: unknown}[] {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir)
    .filter(name => name.endsWith('.json'))
    .map(name => {
      const file = path.join(dir, name);
      const raw = JSON.parse(fs.readFileSync(file, 'utf-8'));
      return {file, raw};
    });
}

function validateAll(
  files: readonly {file: string; raw: unknown}[],
  schema: {safeParse: (raw: unknown) => {success: boolean; error?: unknown}},
  label: string,
): number {
  let failed = 0;
  for (const {file, raw} of files) {
    const r = schema.safeParse(raw);
    if (r.success) {
      // eslint-disable-next-line no-console
      console.log(`  ✓ ${label} ${path.relative(REPO, file)}`);
    } else {
      failed++;
      console.error(
        `  ✗ ${label} ${path.relative(REPO, file)}: ${JSON.stringify(r.error, null, 2)}`,
      );
    }
  }
  return failed;
}

function emitSchemas(): void {
  fs.mkdirSync(SCHEMA_OUT, {recursive: true});
  fs.writeFileSync(
    path.join(SCHEMA_OUT, 'action-manifest.schema.json'),
    JSON.stringify(zodToJsonSchema(ActionManifestSchema, 'ActionManifest'), null, 2) + '\n',
  );
  fs.writeFileSync(
    path.join(SCHEMA_OUT, 'workflow-definition.schema.json'),
    JSON.stringify(
      zodToJsonSchema(WorkflowDefinitionSchema, 'WorkflowDefinition'),
      null,
      2,
    ) + '\n',
  );
  // eslint-disable-next-line no-console
  console.log(`  ✓ wrote schemas to ${path.relative(REPO, SCHEMA_OUT)}/`);
}

function main(): void {
  const emit = process.argv.includes('--emit');

  // eslint-disable-next-line no-console
  console.log('Validating action manifests…');
  const manifestFiles = readJSONFiles(MANIFEST_DIR);
  const manifestErrors = validateAll(manifestFiles, ActionManifestSchema, 'manifest');

  // eslint-disable-next-line no-console
  console.log('\nValidating workflows…');
  const workflowFiles = readJSONFiles(WORKFLOW_DIR);
  const workflowErrors = validateAll(workflowFiles, WorkflowDefinitionSchema, 'workflow');

  const total = manifestErrors + workflowErrors;
  if (total > 0) {
    console.error(`\n${total} validation error(s).`);
    process.exit(1);
  }

  if (emit) {
    // eslint-disable-next-line no-console
    console.log('\nEmitting JSON Schemas…');
    emitSchemas();
  }

  // eslint-disable-next-line no-console
  console.log(
    `\n${manifestFiles.length} manifests + ${workflowFiles.length} workflows OK.`,
  );
}

main();
