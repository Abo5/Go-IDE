import {z} from 'zod';

export const WorkflowStepBindingSchema = z.object({
  /** Input name on the current step. */
  to: z.string().min(1),
  /**
   * Source of the value:
   *   "input.X"           — top-level workflow input
   *   "step:N.output.Y"   — output Y of step index N (0-based, must be < current)
   *   "param.X"           — workflow-level parameter
   */
  from: z.string().regex(
    /^(input\.[A-Za-z_][A-Za-z0-9_]*|step:\d+\.output\.[A-Za-z_][A-Za-z0-9_]*|param\.[A-Za-z_][A-Za-z0-9_]*)$/,
    'binding must be input.X, step:N.output.Y, or param.X',
  ),
});

export const WorkflowStepSchema = z.object({
  actionID: z.string().min(1),
  bindings: z.array(WorkflowStepBindingSchema).default([]),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
});

export const WorkflowDefinitionSchema = z
  .object({
    id: z.string().min(1),
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    displayName: z.string().min(1),
    schemaVersion: z.literal(1),
    inputs: z.record(z.string(), z.unknown()).default({}),
    params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
    steps: z.array(WorkflowStepSchema).min(1),
  })
  .strict();

export type WorkflowStepBinding = z.infer<typeof WorkflowStepBindingSchema>;
export type WorkflowStep = z.infer<typeof WorkflowStepSchema>;
export type WorkflowDefinition = z.infer<typeof WorkflowDefinitionSchema>;

export class WorkflowValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkflowValidationError';
  }
}
