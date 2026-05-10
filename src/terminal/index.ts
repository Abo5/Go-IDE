import {Platform} from 'react-native';
import {getNativeBridges} from '../native';
import {isEmbeddedShellAvailable} from '../native/embeddedShell';
import {DevTerminalSession, TerminalFS} from './DevTerminalSession';
import {EmbeddedShellSession} from './EmbeddedShellSession';
import {RemoteTerminalSession} from './RemoteTerminalSession';
import {ITerminalSession} from './types';

export * from './types';
export {DevTerminalSession, EmbeddedShellSession, RemoteTerminalSession};
export type {TerminalFS} from './DevTerminalSession';

/**
 * Builds the right session for the current environment.
 *   - iOS with bridge present → RemoteTerminalSession
 *   - Android with the embedded shell module → EmbeddedShellSession
 *     (a real `/system/bin/sh`, ADR-0008 Phase 1)
 *   - everything else → DevTerminalSession (closed-registry, used in
 *     jest and on dev machines without a native bridge)
 *
 * `fs` is kept on the signature for back-compat — it's only used by
 * the dev session. The embedded session just runs commands the
 * Android system already knows about.
 */
export async function startTerminalSession(
  workspaceID: string | null = null,
  fs: TerminalFS | null = null,
): Promise<ITerminalSession> {
  if (Platform.OS === 'ios') {
    const bridges = getNativeBridges();
    if (bridges.terminal) {
      return RemoteTerminalSession.start(bridges.terminal, workspaceID);
    }
  }
  if (Platform.OS === 'android' && isEmbeddedShellAvailable()) {
    return new EmbeddedShellSession();
  }
  return new DevTerminalSession(fs);
}
