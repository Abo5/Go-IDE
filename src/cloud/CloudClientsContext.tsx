import React, {
  createContext,
  ReactNode,
  useContext,
  useMemo,
} from 'react';
import {HttpClient} from './httpClient';
import {ModuleResolverClient} from './moduleResolverClient';
import {BuildClient} from './buildClient';
import {CloudLSPClient} from './lspClient';

export interface CloudConfig {
  moduleResolverURL: string;
  buildURL: string;
  lspURL: string;
  authToken?: () => string | null;
}

export interface CloudClients {
  config: CloudConfig;
  moduleResolver: ModuleResolverClient | null;
  build: BuildClient | null;
  lsp: CloudLSPClient | null;
}

const CloudClientsContext = createContext<CloudClients | null>(null);

export interface CloudClientsProviderProps {
  children: ReactNode;
  config: CloudConfig;
  /** Pre-built clients (tests pass these in to avoid live connections). */
  override?: Partial<Omit<CloudClients, 'config'>>;
}

export function CloudClientsProvider({
  children,
  config,
  override,
}: CloudClientsProviderProps): React.JSX.Element {
  const value = useMemo<CloudClients>(() => {
    const moduleResolver =
      override?.moduleResolver !== undefined
        ? override.moduleResolver
        : config.moduleResolverURL
          ? new ModuleResolverClient(
              new HttpClient({
                baseURL: config.moduleResolverURL,
                authToken: config.authToken,
              }),
            )
          : null;
    const build =
      override?.build !== undefined
        ? override.build
        : config.buildURL
          ? new BuildClient(
              new HttpClient({
                baseURL: config.buildURL,
                authToken: config.authToken,
              }),
            )
          : null;
    const lsp =
      override?.lsp !== undefined
        ? override.lsp
        : config.lspURL
          ? new CloudLSPClient({url: config.lspURL, authToken: config.authToken})
          : null;
    return {config, moduleResolver, build, lsp};
  }, [config, override]);

  return (
    <CloudClientsContext.Provider value={value}>
      {children}
    </CloudClientsContext.Provider>
  );
}

export function useCloudClients(): CloudClients {
  const ctx = useContext(CloudClientsContext);
  if (!ctx) {
    throw new Error(
      'useCloudClients must be used inside <CloudClientsProvider>',
    );
  }
  return ctx;
}

export function useBuildClient(): BuildClient | null {
  return useCloudClients().build;
}

export function useModuleResolverClient(): ModuleResolverClient | null {
  return useCloudClients().moduleResolver;
}

export function useLSPClient(): CloudLSPClient | null {
  return useCloudClients().lsp;
}
