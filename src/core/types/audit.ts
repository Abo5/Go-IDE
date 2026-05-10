import {Capability} from './capabilities';

export interface AuditEntry {
  readonly invocationID: string;
  readonly actionID: string;
  readonly workspaceID: string | null;
  readonly startedAt: number;
  readonly finishedAt: number;
  readonly durationMs: number;
  readonly capabilitiesUsed: readonly Capability[];
  readonly status: 'ok' | 'error' | 'cancelled' | 'denied';
  readonly errorName?: string;
  readonly errorMessage?: string;
}

export interface AuditSink {
  record(entry: AuditEntry): void;
  list(limit?: number): readonly AuditEntry[];
}

export class InMemoryAuditSink implements AuditSink {
  private readonly entries: AuditEntry[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
  }

  record(entry: AuditEntry): void {
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries);
    }
  }

  list(limit?: number): readonly AuditEntry[] {
    if (limit === undefined) {return [...this.entries];}
    return this.entries.slice(-limit);
  }
}
