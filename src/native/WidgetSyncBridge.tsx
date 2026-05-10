import React from 'react';
import {useActiveWorkspaceID, useWorkspaces} from '../workspace/react';
import {useWidgetSync} from './widgetSync';

/**
 * Mounts inside <WorkspaceProvider> and keeps the Android home-screen
 * widget in sync with the user's workspace state. Renders nothing.
 *
 * Lives here (and not inside HomeScreen) so the sync continues even
 * when the user is on a different screen — the widget should reflect
 * the latest active workspace regardless of focus.
 */
export function WidgetSyncBridge(): React.JSX.Element | null {
  const {id} = useActiveWorkspaceID();
  const workspaces = useWorkspaces();
  const active = id ? workspaces.find(w => w.id === id) ?? null : null;
  useWidgetSync(active, workspaces);
  return null;
}
