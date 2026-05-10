import {z} from 'zod';
import {CapabilitySchema} from './capabilities';
import {FileTypeSchema} from './files';

export const LocalizedStringSchema = z.record(z.string(), z.string());

export const ActionInputDefSchema = z.object({
  name: z.string().min(1),
  type: FileTypeSchema.or(z.literal('text')).or(z.literal('url')),
  multiple: z.boolean().default(false),
  required: z.boolean().default(true),
});

export const ActionOutputDefSchema = z.object({
  name: z.string().min(1),
  type: FileTypeSchema.or(z.literal('text')).or(z.literal('url')),
});

const ParameterBase = z.object({
  name: z.string().min(1),
  required: z.boolean().default(false),
});

export const ActionParameterDefSchema = z.discriminatedUnion('type', [
  ParameterBase.extend({
    type: z.literal('string'),
    default: z.string().optional(),
  }),
  ParameterBase.extend({
    type: z.literal('number'),
    default: z.number().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  }),
  ParameterBase.extend({
    type: z.literal('boolean'),
    default: z.boolean().optional(),
  }),
  ParameterBase.extend({
    type: z.literal('enum'),
    values: z.array(z.string().min(1)).min(1),
    default: z.string().optional(),
  }),
]);

export const ActionCategorySchema = z.enum([
  'pdf',
  'image',
  'text',
  'workspace',
  'developer',
  'utility',
]);

export const ActionManifestSchema = z
  .object({
    id: z
      .string()
      .min(3)
      .regex(
        /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/,
        'id must be reverse-DNS style: com.example.actions.foo',
      ),
    version: z.string().regex(/^\d+\.\d+\.\d+$/, 'must be semver MAJOR.MINOR.PATCH'),
    displayName: LocalizedStringSchema,
    description: LocalizedStringSchema.optional(),
    icon: z.string().optional(),
    category: ActionCategorySchema,
    inputs: z.array(ActionInputDefSchema).default([]),
    outputs: z.array(ActionOutputDefSchema).min(1),
    parameters: z.array(ActionParameterDefSchema).default([]),
    capabilities: z.array(CapabilitySchema).default([]),
    handler: z.string().min(1),
    expectedDurationMs: z.number().int().positive().optional(),
    minIOS: z.string().optional(),
    signature: z.string().optional(),
  })
  .strict();

export type ActionInputDef = z.infer<typeof ActionInputDefSchema>;
export type ActionOutputDef = z.infer<typeof ActionOutputDefSchema>;
export type ActionParameterDef = z.infer<typeof ActionParameterDefSchema>;
export type ActionCategory = z.infer<typeof ActionCategorySchema>;
export type ActionManifest = z.infer<typeof ActionManifestSchema>;
export type LocalizedString = z.infer<typeof LocalizedStringSchema>;

export class ManifestValidationError extends Error {
  readonly issues: ReadonlyArray<{path: string; message: string}>;

  constructor(issues: z.ZodIssue[]) {
    const flat = issues.map(i => ({
      path: i.path.join('.'),
      message: i.message,
    }));
    super(
      `Invalid manifest: ${flat
        .map(f => `${f.path || '<root>'}: ${f.message}`)
        .join('; ')}`,
    );
    this.name = 'ManifestValidationError';
    this.issues = flat;
  }
}

export function parseManifest(raw: unknown): ActionManifest {
  const parsed = ActionManifestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ManifestValidationError(parsed.error.issues);
  }
  return parsed.data;
}
