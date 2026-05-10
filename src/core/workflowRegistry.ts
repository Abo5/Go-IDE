import {WorkflowDefinition, WorkflowDefinitionSchema} from './types';

/**
 * Holds parsed `WorkflowDefinition` instances. Closed at boot — runtime
 * additions are not allowed for the same App Store reasons that govern
 * action handlers. New workflows ship as bundled JSON.
 */
export class WorkflowRegistry {
  private readonly map = new Map<string, WorkflowDefinition>();

  register(raw: unknown): WorkflowDefinition {
    const wf = WorkflowDefinitionSchema.parse(raw);
    if (this.map.has(wf.id)) {
      throw new Error(`Workflow "${wf.id}" already registered`);
    }
    this.map.set(wf.id, wf);
    return wf;
  }

  has(id: string): boolean {
    return this.map.has(id);
  }

  get(id: string): WorkflowDefinition {
    const wf = this.map.get(id);
    if (!wf) {throw new Error(`Workflow "${id}" not found`);}
    return wf;
  }

  list(): readonly WorkflowDefinition[] {
    return Array.from(this.map.values()).sort((a, b) =>
      a.displayName.localeCompare(b.displayName),
    );
  }
}
