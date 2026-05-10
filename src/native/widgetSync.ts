import {useEffect} from 'react';
import {Platform} from 'react-native';
import {getNativeBridges} from './index';
import {Workspace} from '../workspace/types';

/**
 * Keeps the Android "Recent Workspace" widget in sync with the active
 * workspace. The hook is a no-op on iOS / web because the widget bridge
 * is Android-only.
 *
 * Behaviour:
 *  - When the active workspace changes, push id + name to the widget.
 *  - When the active workspace is cleared (id = null), clear the widget.
 *  - When the widget bridge isn't available (jest, dev web), do nothing
 *    silently — the rest of the app is unaffected.
 */
export function useWidgetSync(
  active: Workspace | null,
  workspaces: readonly Workspace[],
): void {
  useEffect(() => {
    if (Platform.OS !== 'android') {return;}
    const widget = getNativeBridges().widget;
    if (!widget) {return;}

    if (!active) {
      // Fall back to the most-recent workspace if any exists, else clear.
      const mostRecent = workspaces[0];
      if (mostRecent) {
        void widget.updateRecentWorkspace(mostRecent.id, mostRecent.name);
      } else {
        void widget.clearRecentWorkspace();
      }
      return;
    }
    void widget.updateRecentWorkspace(active.id, active.name);
  }, [active, workspaces]);
}
