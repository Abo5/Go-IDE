import {FilePointer} from '../core/types';

export interface SharedFileToken {
  /** Opaque id minted by the Share Extension. */
  token: string;
  /** Files staged in the App Group. */
  files: readonly FilePointer[];
}

export interface SharedFileResolver {
  /** Look up the staged files for a token. Returns null if the token is unknown. */
  resolve(token: string): Promise<SharedFileToken | null>;
}
