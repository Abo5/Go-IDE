import React from 'react';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import IdeApp from './ide/IdeApp';
import {ErrorBoundary} from './components/ErrorBoundary';
import {useRegistry} from './core/react';

/**
 * Root of the app. The UI is the single-screen VS Code-style Go IDE
 * (`IdeApp`) — title bar + activity bar + Monaco editor tabs + floating
 * file/module explorer + output panel + status bar. This replaced the
 * earlier multi-tab navigator so the experience mirrors the Ruby IDE
 * design, retargeted to Go.
 */
export default function App(): React.JSX.Element {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <IdeApp />
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

// Re-exported for the legacy screens/utilities that still reference them.
// Those screens are no longer mounted, but keeping the exports avoids
// breaking their imports.
export {useRegistry};

export type RootStackParamList = {
  Onboarding: undefined;
  Main: undefined;
  Workspace: undefined;
  Editor: {workspaceID: string; filePath: string};
  ActionRun: {actionID: string};
  Activity: undefined;
  ShareImport: {token: string};
  Workflows: undefined;
  TerminalDetail: undefined;
};
