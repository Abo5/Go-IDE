import {z} from 'zod';

export const WorkspaceIDSchema = z
  .string()
  .min(1)
  .regex(/^[A-Za-z0-9_-]{1,64}$/, 'workspaceId must be 1-64 chars [A-Za-z0-9_-]');

export const WorkspaceSchema = z
  .object({
    id: WorkspaceIDSchema,
    name: z.string().min(1).max(80),
    createdAt: z.number().int().nonnegative(),
    updatedAt: z.number().int().nonnegative(),
    /** Free-form metadata (e.g., last open file). Bounded to keep payloads small. */
    metadata: z.record(z.string(), z.string()).default({}),
  })
  .strict();

export type Workspace = z.infer<typeof WorkspaceSchema>;

export const WorkspaceFileSchema = z
  .object({
    workspaceID: WorkspaceIDSchema,
    /** Path relative to workspace root, slash-separated, no leading slash, no `..`. */
    path: z
      .string()
      .min(1)
      .max(512)
      .refine(p => !p.startsWith('/'), {
        message: 'path must be relative (no leading slash)',
      })
      .refine(p => !p.split('/').includes('..'), {
        message: 'path must not contain ".."',
      }),
    sizeBytes: z.number().int().nonnegative(),
    /** True for directories (size = 0). */
    isDirectory: z.boolean(),
    updatedAt: z.number().int().nonnegative(),
  })
  .strict();

export type WorkspaceFile = z.infer<typeof WorkspaceFileSchema>;

export class WorkspaceError extends Error {
  readonly kind:
    | 'not_found'
    | 'duplicate'
    | 'invalid_path'
    | 'is_directory'
    | 'not_a_directory';
  constructor(kind: WorkspaceError['kind'], message: string) {
    super(message);
    this.kind = kind;
    this.name = 'WorkspaceError';
  }
}
