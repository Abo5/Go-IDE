import {Capability} from './types/capabilities';

/**
 * A CapabilityPolicy decides whether a given action is allowed to use a
 * capability in a given context (workspace, session). Policies are pluggable
 * — production wires this to user settings, tests wire to a permissive policy.
 */
export interface CapabilityPolicy {
  isGranted(capability: Capability, ctx: {actionID: string; workspaceID: string | null}): boolean;
}

export class AllowAllPolicy implements CapabilityPolicy {
  isGranted(): boolean {
    return true;
  }
}

export class DenyAllPolicy implements CapabilityPolicy {
  isGranted(): boolean {
    return false;
  }
}

export class StaticPolicy implements CapabilityPolicy {
  private readonly granted: ReadonlySet<Capability>;

  constructor(granted: readonly Capability[]) {
    this.granted = new Set(granted);
  }

  isGranted(capability: Capability): boolean {
    return this.granted.has(capability);
  }
}
