import RNFS from 'react-native-fs';
import {WORKSPACE_DIR} from './workspace';
import {goGet, goDropRequire} from '../native/run';

export interface Library {
  name: string; // module path, e.g. github.com/fatih/color
  path: string; // unique id (= module path)
  version: string; // e.g. v1.16.0
}

const GO_MOD = `${WORKSPACE_DIR}/go.mod`;

/**
 * List third-party modules by parsing the workspace `go.mod` require
 * directives (both the block form and single-line form).
 */
export async function listLibraries(): Promise<Library[]> {
  if (!(await RNFS.exists(GO_MOD))) {return [];}
  const text = await RNFS.readFile(GO_MOD, 'utf8');
  const libs: Library[] = [];
  let inBlock = false;
  for (const raw of text.split('\n')) {
    // Hide transitive deps (`// indirect`) — show only what the user added.
    const isIndirect = /\/\/\s*indirect/.test(raw);
    const line = raw.replace(/\/\/.*$/, '').trim();
    if (!line) {continue;}
    if (line.startsWith('require (')) {
      inBlock = true;
      continue;
    }
    if (inBlock && line === ')') {
      inBlock = false;
      continue;
    }
    let spec: string | null = null;
    if (inBlock) {
      spec = line;
    } else if (line.startsWith('require ')) {
      spec = line.slice('require '.length).trim();
    }
    if (!spec || isIndirect) {continue;}
    const parts = spec.split(/\s+/);
    const name = parts[0];
    const version = parts[1] ?? '';
    if (name) {
      libs.push({name, path: name, version});
    }
  }
  return libs;
}

/** `go get` a module spec (e.g. `github.com/fatih/color` or `…@latest`). */
export async function addLibrary(
  spec: string,
  onLog?: (msg: string) => void,
): Promise<{name: string}> {
  onLog?.(`Fetching ${spec} …`);
  const res = await goGet(spec);
  if (res.stdout) {onLog?.(res.stdout.replace(/\n$/, ''));}
  if (res.stderr) {onLog?.(res.stderr.replace(/\n$/, ''));}
  if (res.exitCode !== 0) {
    throw new Error(res.stderr || res.errorMessage || `go get exited ${res.exitCode}`);
  }
  return {name: spec.split('@')[0]};
}

/** Remove a module require and tidy. */
export async function deleteLibrary(modulePath: string): Promise<void> {
  const res = await goDropRequire(modulePath);
  if (res.exitCode !== 0) {
    throw new Error(res.stderr || res.errorMessage || `go mod edit exited ${res.exitCode}`);
  }
}
