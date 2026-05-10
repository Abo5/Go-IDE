import {z} from 'zod';

export const CAPABILITIES = [
  'read.workspace',
  'write.workspace',
  'read.shared',
  'write.shared',
  'network.cloudbuild',
  'network.cloudlsp',
  'network.module_resolver',
  'ocr.text',
  'pdf.read',
  'pdf.write',
] as const;

export type Capability = (typeof CAPABILITIES)[number];

export const CapabilitySchema = z.enum(CAPABILITIES);

export class CapabilityDeniedError extends Error {
  readonly capability: Capability;
  readonly actionID: string;

  constructor(capability: Capability, actionID: string) {
    super(`Capability "${capability}" denied for action "${actionID}"`);
    this.name = 'CapabilityDeniedError';
    this.capability = capability;
    this.actionID = actionID;
  }
}
