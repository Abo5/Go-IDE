import {WorkspaceStore} from './store';

export interface SeedResult {
  workspaceID: string;
  created: boolean;
}

const DEMO_ID = 'ws_demo';
const DEMO_NAME = 'Hello, Codex';

const MAIN_GO = `package main

import "fmt"

func main() {
\tfmt.Println("Hello, Codex!")
}
`;

const README = `# Hello, Codex

Welcome — this workspace was created automatically when you finished
onboarding. Try the following:

  • Tap a file to open the editor.
  • Hit ⚡ Build to send this workspace to the cloud build service
    (configure URLs in Settings → Cloud first).
  • Visit the Actions screen to convert files, run OCR, and more.

You can delete this workspace anytime from Settings → Workspaces.
`;

/**
 * Creates a one-time demo workspace if the user doesn't have one yet.
 * Idempotent: safe to call multiple times. Returns whether anything was
 * created so callers can decide whether to surface the workspace in UI.
 */
export async function seedDemoWorkspace(
  store: WorkspaceStore,
): Promise<SeedResult> {
  if (store.hasWorkspace(DEMO_ID)) {
    return {workspaceID: DEMO_ID, created: false};
  }
  if (store.listWorkspaces().length > 0) {
    // User already has workspaces — don't add ours uninvited.
    return {workspaceID: '', created: false};
  }
  await store.createWorkspace({id: DEMO_ID, name: DEMO_NAME});
  await store.writeFile({
    workspaceID: DEMO_ID,
    path: 'main.go',
    content: MAIN_GO,
  });
  await store.writeFile({
    workspaceID: DEMO_ID,
    path: 'README.md',
    content: README,
  });
  return {workspaceID: DEMO_ID, created: true};
}
