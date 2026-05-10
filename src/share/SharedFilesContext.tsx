import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
} from 'react';
import {SharedFileResolver} from './types';
import {InMemorySharedFileResolver} from './InMemorySharedFileResolver';
import {attachNativeShareBridge, BridgeOptions} from './nativeShareBridge';

const SharedFilesContext = createContext<SharedFileResolver | null>(null);

export interface SharedFilesProviderProps {
  children: ReactNode;
  /** Pre-built resolver. Tests pass one in to seed tokens. */
  resolver?: SharedFileResolver;
  /**
   * If true (default in production, off in unit tests), attach the
   * native share bridge so `IncomingShareRouter` can deliver tokens.
   * The default `InMemorySharedFileResolver` supports it; a custom
   * resolver that doesn't expose `put()` should pass `false`.
   */
  attachNativeBridge?: boolean;
  /** Bridge customisation (test hooks, deep-link disable). */
  bridgeOptions?: BridgeOptions;
}

export function SharedFilesProvider({
  children,
  resolver,
  attachNativeBridge = true,
  bridgeOptions,
}: SharedFilesProviderProps): React.JSX.Element {
  const value = useMemo(
    () => resolver ?? new InMemorySharedFileResolver(),
    [resolver],
  );

  useEffect(() => {
    if (!attachNativeBridge) {
      return undefined;
    }
    if (!(value instanceof InMemorySharedFileResolver)) {
      return undefined;
    }
    return attachNativeShareBridge(value, bridgeOptions);
  }, [value, attachNativeBridge, bridgeOptions]);

  return (
    <SharedFilesContext.Provider value={value}>
      {children}
    </SharedFilesContext.Provider>
  );
}

export function useSharedFileResolver(): SharedFileResolver {
  const ctx = useContext(SharedFilesContext);
  if (!ctx) {
    throw new Error(
      'useSharedFileResolver must be used inside <SharedFilesProvider>',
    );
  }
  return ctx;
}
