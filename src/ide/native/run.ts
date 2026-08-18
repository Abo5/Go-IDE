import {runInTermuxCapturing, TermuxResult} from '../../native/termux';
import {WORKSPACE_DIR} from '../fs/workspace';

const BASH = '/data/data/com.termux/files/usr/bin/bash';

// Termux reaches our shared-storage workspace either directly (with storage
// permission) or via the symlink created by `termux-setup-storage`.
function cdWorkspace(): string {
  return `cd "${WORKSPACE_DIR}" 2>/dev/null || cd "$HOME/storage/shared/GoIDE" 2>/dev/null || { echo "Cannot reach workspace. In Termux run: termux-setup-storage" >&2; exit 7; }`;
}

function relPath(absPath: string): string {
  if (absPath.startsWith(WORKSPACE_DIR + '/')) {
    return absPath.slice(WORKSPACE_DIR.length + 1);
  }
  return absPath.split('/').pop() ?? absPath;
}

/**
 * `go run` a file from the workspace via Termux, capturing stdout/stderr.
 * The file is already saved to shared storage, so Termux reads it directly —
 * this means modules in go.mod and sibling files in the package work.
 */
export async function runGoFile(absPath: string, stdin: string): Promise<TermuxResult> {
  const rel = relPath(absPath);
  const tag = `GOIDE_STDIN_${Date.now()}`;
  const redirect = stdin && stdin.length > 0 ? ` <<'${tag}'\n${stdin}\n${tag}` : '';
  const script = `${cdWorkspace()}\ngo run "./${rel}"${redirect}\n`;
  return runInTermuxCapturing(BASH, ['-lc', script], {});
}

/**
 * `go get` a module into the workspace's go.mod and download it to the module
 * cache. We deliberately do NOT run `go mod tidy` here: tidy strips any module
 * that isn't imported yet, so a freshly-added library would vanish before the
 * user gets to `import` it. The require stays until the user removes it.
 */
export async function goGet(spec: string): Promise<TermuxResult> {
  const script = `${cdWorkspace()}\nGOFLAGS=-mod=mod go get ${JSON.stringify(spec)}\n`;
  return runInTermuxCapturing(BASH, ['-lc', script], {});
}

/**
 * Remove a require from go.mod. No `go mod tidy` — tidy would re-add the module
 * if it is still imported anywhere, so the explicit drop is what the user sees.
 */
export async function goDropRequire(modulePath: string): Promise<TermuxResult> {
  const script = `${cdWorkspace()}\ngo mod edit -droprequire=${JSON.stringify(modulePath)}\n`;
  return runInTermuxCapturing(BASH, ['-lc', script], {});
}

/** `go version`, used for the status-bar label. */
export async function goVersion(): Promise<TermuxResult> {
  return runInTermuxCapturing(BASH, ['-lc', 'go version'], {});
}
