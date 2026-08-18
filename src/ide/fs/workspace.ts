import RNFS from 'react-native-fs';

/**
 * Workspace lives on shared storage so that BOTH this app and Termux can read
 * the script files. Termux reaches it at the same absolute path after the user
 * runs `termux-setup-storage` (it maps to ~/storage/shared).
 */
export const WORKSPACE_DIR = `${RNFS.ExternalStorageDirectoryPath}/GoIDE`;

export interface FileNode {
  name: string;
  path: string;
  isDir: boolean;
  children?: FileNode[];
}

export async function ensureWorkspace(): Promise<void> {
  const exists = await RNFS.exists(WORKSPACE_DIR);
  if (!exists) {
    await RNFS.mkdir(WORKSPACE_DIR);
  }

  // A go.mod so `go run` / modules work out of the box.
  const goMod = `${WORKSPACE_DIR}/go.mod`;
  if (!(await RNFS.exists(goMod))) {
    await RNFS.writeFile(goMod, 'module goide/playground\n\ngo 1.21\n', 'utf8');
  }

  // Seed a sample file on first run.
  const sample = `${WORKSPACE_DIR}/main.go`;
  if (!(await RNFS.exists(sample))) {
    await RNFS.writeFile(
      sample,
      [
        '// Welcome to Go IDE',
        '// Press the ▶ Run button to execute this file on-device (go run, via Termux).',
        '',
        'package main',
        '',
        'import "fmt"',
        '',
        'func greet(name string) string {',
        '\treturn fmt.Sprintf("Hello, %s!", name)',
        '}',
        '',
        'func main() {',
        '\tfor i := 1; i <= 3; i++ {',
        '\t\tfmt.Println(greet(fmt.Sprintf("Go %d", i)))',
        '\t}',
        '}',
        '',
      ].join('\n'),
      'utf8',
    );
  }

  // Demonstrates stdin: open the Input panel, type a name, then Run.
  const inputDemo = `${WORKSPACE_DIR}/input_demo.go`;
  if (!(await RNFS.exists(inputDemo))) {
    await RNFS.writeFile(
      inputDemo,
      [
        '// Open the Input panel (keyboard icon, left bar), type your name, then Run.',
        'package main',
        '',
        'import (',
        '\t"bufio"',
        '\t"fmt"',
        '\t"os"',
        '\t"strings"',
        ')',
        '',
        'func main() {',
        '\tr := bufio.NewReader(os.Stdin)',
        '\tfmt.Print("What is your name? ")',
        '\tname, _ := r.ReadString(\'\\n\')',
        '\tname = strings.TrimSpace(name)',
        '\tif name == "" {',
        '\t\tname = "world"',
        '\t}',
        '\tfmt.Printf("Hello, %s!\\n", name)',
        '}',
        '',
      ].join('\n'),
      'utf8',
    );
  }
}

export async function listTree(dir: string = WORKSPACE_DIR): Promise<FileNode[]> {
  const items = await RNFS.readDir(dir);
  const nodes: FileNode[] = [];
  for (const it of items) {
    const node: FileNode = {
      name: it.name,
      path: it.path,
      isDir: it.isDirectory(),
    };
    if (node.isDir) {
      try {
        node.children = await listTree(it.path);
      } catch {
        node.children = [];
      }
    }
    nodes.push(node);
  }
  // Folders first, then files, alphabetical.
  nodes.sort((a, b) => {
    if (a.isDir !== b.isDir) {return a.isDir ? -1 : 1;}
    return a.name.localeCompare(b.name);
  });
  return nodes;
}

export async function readFile(path: string): Promise<string> {
  return RNFS.readFile(path, 'utf8');
}

export async function writeFile(path: string, content: string): Promise<void> {
  await RNFS.writeFile(path, content, 'utf8');
}

export async function createFile(name: string, dir: string = WORKSPACE_DIR): Promise<string> {
  const path = `${dir}/${name}`;
  if (!(await RNFS.exists(path))) {
    await RNFS.writeFile(path, '', 'utf8');
  }
  return path;
}

export async function createFolder(name: string, dir: string = WORKSPACE_DIR): Promise<string> {
  const path = `${dir}/${name}`;
  await RNFS.mkdir(path);
  return path;
}

export async function deletePath(path: string): Promise<void> {
  await RNFS.unlink(path);
}

export async function renamePath(oldPath: string, newPath: string): Promise<void> {
  await RNFS.moveFile(oldPath, newPath);
}
