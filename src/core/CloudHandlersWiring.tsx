import {useEffect} from 'react';
import {useRegistry} from './react';
import {CloudBuildHandler} from './handlers/cloudBuildHandler';
import {useBuildClient} from '../cloud/CloudClientsContext';
import {useWorkspaceStore} from '../workspace/react';

/**
 * Mounts inside RegistryProvider. When a `BuildClient` becomes available
 * (cloud URL configured), it swaps the stub `cloud.buildGo` handler with
 * the real one. The TS stub stays as a fallback when cloud is not yet
 * configured so the app remains functional.
 */
export function CloudHandlersWiring(): null {
  const registry = useRegistry();
  const buildClient = useBuildClient();
  const workspaceStore = useWorkspaceStore();

  useEffect(() => {
    if (!buildClient) {return;}
    registry.replaceHandler(
      new CloudBuildHandler({buildClient, workspaceStore}),
    );
  }, [registry, buildClient, workspaceStore]);

  return null;
}
