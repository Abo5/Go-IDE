import {z} from 'zod';

/**
 * Wire types matching `cloud-services/shared/types.go` 1:1.
 * If you change a shape here, update the Go side and run integration tests.
 */

export const ResolveRequestSchema = z.object({
  workspaceId: z.string().min(1),
  module: z.string().min(1),
  version: z.string().min(1),
});
export type ResolveRequest = z.infer<typeof ResolveRequestSchema>;

export const ModuleRefSchema = z.object({
  module: z.string(),
  version: z.string(),
});
export type ModuleRef = z.infer<typeof ModuleRefSchema>;

export const AdvisorySchema = z.object({
  id: z.string(),
  severity: z.string(),
  summary: z.string(),
  url: z.string(),
  fixedIn: z.string().optional(),
});
export type Advisory = z.infer<typeof AdvisorySchema>;

export const ResolveResponseSchema = z.object({
  module: z.string(),
  version: z.string(),
  goMod: z.string(),
  goSum: z.string(),
  sizeBytes: z.number(),
  dependencies: z.array(ModuleRefSchema),
  advisories: z.array(AdvisorySchema),
  resolvedAt: z.number(),
});
export type ResolveResponse = z.infer<typeof ResolveResponseSchema>;

export const BuildCommandSchema = z.enum(['build', 'test', 'vet']);
export type BuildCommand = z.infer<typeof BuildCommandSchema>;

export const BuildRequestSchema = z.object({
  workspaceId: z.string().min(1),
  snapshotKey: z.string().min(1),
  command: BuildCommandSchema,
  args: z.array(z.string()).optional(),
});
export type BuildRequest = z.infer<typeof BuildRequestSchema>;

export const BuildResponseSchema = z.object({
  exitCode: z.number(),
  stdout: z.string(),
  stderr: z.string(),
  durationMs: z.number(),
});
export type BuildResponse = z.infer<typeof BuildResponseSchema>;

export const SnapshotFileSchema = z.object({
  path: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  hash: z.string().min(1),
});
export type SnapshotFile = z.infer<typeof SnapshotFileSchema>;

export const SnapshotManifestRequestSchema = z.object({
  workspaceId: z.string().min(1),
  files: z.array(SnapshotFileSchema).min(1),
});
export type SnapshotManifestRequest = z.infer<typeof SnapshotManifestRequestSchema>;

export const SnapshotManifestResponseSchema = z.object({
  snapshotKey: z.string().min(1),
  missingFiles: z.array(z.string()),
  createdAt: z.number(),
});
export type SnapshotManifestResponse = z.infer<typeof SnapshotManifestResponseSchema>;

export const ErrorBodySchema = z.object({
  code: z.string(),
  message: z.string(),
});
export type ErrorBody = z.infer<typeof ErrorBodySchema>;
