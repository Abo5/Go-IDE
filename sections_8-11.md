# iOS Go IDE + Smart File Actions App
## Sections 8-11: Recommended Architecture, Terminal Core Design, Go IDE Strategy, Smart File Actions

---

## 8. Recommended Architecture

### 8.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    React Native UI Layer                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Editor     │  │   Terminal   │  │  File Browser│      │
│  │   Screen     │  │   Screen     │  │    Screen    │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                  JavaScript Business Logic                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Redux      │  │  Services    │  │  Utilities   │      │
│  │   Store      │  │  Layer       │  │              │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                    Native Modules Bridge                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Editor     │  │   Terminal   │  │     Go       │      │
│  │   Module     │  │   Module     │  │   Runtime    │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                    Native Implementation                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Monaco     │  │   xterm.js   │  │   Go Mobile  │      │
│  │   Editor     │  │   Wrapper    │  │   Framework  │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                      iOS System APIs                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Files      │  │   Spotlight  │  │  App Groups  │      │
│  │    App       │  │              │  │              │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

### 8.2 Technology Stack

#### 8.2.1 Frontend Stack

| Layer | Technology | Version | Purpose |
|-------|------------|---------|---------|
| UI Framework | React Native | 0.72+ | Cross-platform UI |
| Language | TypeScript | 5.0+ | Type-safe JavaScript |
| State Management | Redux Toolkit | 1.9+ | Application state |
| Navigation | React Navigation | 6.x | Screen navigation |
| UI Components | React Native Paper | 5.x | Material Design components |
| Editor | Monaco Editor | 0.40+ | Code editing |
| Terminal | xterm.js | 5.3+ | Terminal emulation |

#### 8.2.2 Native Stack

| Layer | Technology | Version | Purpose |
|-------|------------|---------|---------|
| iOS | Swift | 5.9+ | Native iOS code |
| Go Runtime | Go Mobile | Latest | Go code execution |
| Terminal | SwiftTerm | Latest | Native terminal emulation |
| File System | FileManager | iOS API | File operations |

#### 8.2.3 Development Tools

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | 18+ | JavaScript runtime |
| Yarn | 1.22+ | Package manager |
| CocoaPods | Latest | iOS dependency management |
| Xcode | 15+ | iOS development |
| Go | 1.21+ | Go development |

### 8.3 Module Architecture

#### 8.3.1 Module Structure

```
src/
├── components/          # Reusable UI components
│   ├── Editor/         # Editor components
│   ├── Terminal/        # Terminal components
│   ├── FileBrowser/    # File browser components
│   └── Common/         # Common components
├── screens/            # Screen components
│   ├── EditorScreen/   # Main editor screen
│   ├── TerminalScreen/  # Terminal screen
│   ├── FileBrowserScreen/ # File browser screen
│   └── SettingsScreen/ # Settings screen
├── store/              # Redux store
│   ├── slices/         # Redux slices
│   └── middleware/     # Redux middleware
├── services/          # Business logic services
│   ├── editorService/  # Editor service
│   ├── terminalService/ # Terminal service
│   ├── goService/      # Go runtime service
│   └── fileService/    # File service
├── native/             # Native module interfaces
│   ├── EditorModule/   # Editor native module
│   ├── TerminalModule/ # Terminal native module
│   └── GoRuntimeModule/ # Go runtime native module
├── utils/             # Utility functions
├── types/             # TypeScript types
└── constants/         # Constants
```

#### 8.3.2 Native Module Structure

```
ios/
├── Codex/
│   ├── App/           # App delegate and setup
│   ├── Modules/       # Native modules
│   │   ├── EditorModule/
│   │   ├── TerminalModule/
│   │   └── GoRuntimeModule/
│   ├── Extensions/    # App extensions
│   │   ├── ShareExtension/
│   │   └── FileProviderExtension/
│   └── Resources/     # Resources and assets
├── GoRuntime/         # Go runtime code
│   ├── cmd/           # Go commands
│   ├── pkg/           # Go packages
│   └── lib/           # Go libraries
└── Podfile            # CocoaPods dependencies
```

### 8.4 Data Flow Architecture

#### 8.4.1 Redux State Structure

```typescript
interface RootState {
  editor: {
    currentFile: string | null;
    openFiles: string[];
    unsavedChanges: Record<string, string>;
  };
  terminal: {
    sessions: TerminalSession[];
    activeSession: string | null;
  };
  projects: {
    currentProject: Project | null;
    recentProjects: Project[];
  };
  files: {
    fileTree: FileNode[];
    selectedFile: string | null;
  };
  settings: {
    theme: Theme;
    fontSize: number;
    editorSettings: EditorSettings;
    terminalSettings: TerminalSettings;
  };
}
```

#### 8.4.2 Service Layer Architecture

```typescript
// Service interface
interface EditorService {
  openFile(path: string): Promise<void>;
  saveFile(path: string, content: string): Promise<void>;
  closeFile(path: string): Promise<void>;
  getCompletions(position: Position): Promise<Completion[]>;
  getDiagnostics(): Promise<Diagnostic[]>;
}

// Service implementation
class EditorServiceImpl implements EditorService {
  private nativeModule: EditorModule;

  async openFile(path: string): Promise<void> {
    const content = await this.nativeModule.readFile(path);
    // Update Redux store
    store.dispatch(editorActions.openFile({ path, content }));
  }

  // ... other methods
}
```

#### 8.4.3 Native Module Communication

```typescript
// Native module interface
interface EditorModule {
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  getCompletions(params: CompletionParams): Promise<Completion[]>;
  getDiagnostics(): Promise<Diagnostic[]>;
}

// Native module usage
const editorModule = NativeModules.EditorModule;

async function openFile(path: string) {
  const content = await editorModule.readFile(path);
  // Use content
}
```

### 8.5 Key Components

#### 8.5.1 Editor Component

```typescript
interface EditorProps {
  file: string;
  content: string;
  onChange: (content: string) => void;
  onSave: () => void;
}

const Editor: React.FC<EditorProps> = ({ file, content, onChange, onSave }) => {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.setValue(content);
    }
  }, [content]);

  const handleEditorChange = (value: string | undefined) => {
    if (value !== undefined) {
      onChange(value);
    }
  };

  return (
    <MonacoEditor
      ref={editorRef}
      language="go"
      theme="vs-dark"
      value={content}
      onChange={handleEditorChange}
      options={{
        minimap: { enabled: false },
        fontSize: 14,
        lineNumbers: 'on',
        scrollBeyondLastLine: false,
      }}
    />
  );
};
```

#### 8.5.2 Terminal Component

```typescript
interface TerminalProps {
  session: TerminalSession;
  onCommand: (command: string) => void;
}

const Terminal: React.FC<TerminalProps> = ({ session, onCommand }) => {
  const terminalRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);

  useEffect(() => {
    if (terminalRef.current) {
      const terminal = new Terminal({
        cursorBlink: true,
        fontSize: 14,
        fontFamily: 'monospace',
      });

      const fitAddon = new FitAddon();
      terminal.loadAddon(fitAddon);

      terminalRef.current = terminal;
      fitRef.current = fitAddon;

      const container = document.getElementById('terminal-container');
      if (container) {
        terminal.open(container);
        fitAddon.fit();
      }

      // Handle terminal output
      terminal.onData((data) => {
        onCommand(data);
      });
    }

    return () => {
      if (terminalRef.current) {
        terminalRef.current.dispose();
      }
    };
  }, []);

  useEffect(() => {
    if (terminalRef.current && session.output) {
      terminalRef.current.write(session.output);
    }
  }, [session.output]);

  return <div id="terminal-container" style={{ height: '100%' }} />;
};
```

#### 8.5.3 File Browser Component

```typescript
interface FileBrowserProps {
  fileTree: FileNode[];
  selectedFile: string | null;
  onSelectFile: (path: string) => void;
}

const FileBrowser: React.FC<FileBrowserProps> = ({
  fileTree,
  selectedFile,
  onSelectFile,
}) => {
  const renderFileNode = (node: FileNode, level: number = 0) => {
    const paddingLeft = level * 16;

    if (node.type === 'file') {
      return (
        <TouchableOpacity
          key={node.path}
          style={[
            styles.fileNode,
            { paddingLeft },
            selectedFile === node.path && styles.selectedFile,
          ]}
          onPress={() => onSelectFile(node.path)}
        >
          <Text style={styles.fileName}>{node.name}</Text>
        </TouchableOpacity>
      );
    } else {
      return (
        <View key={node.path}>
          <TouchableOpacity
            style={[styles.folderNode, { paddingLeft }]}
            onPress={() => toggleFolder(node.path)}
          >
            <Text style={styles.folderName}>
              {node.expanded ? '▼' : '▶'} {node.name}
            </Text>
          </TouchableOpacity>
          {node.expanded &&
            node.children?.map((child) => renderFileNode(child, level + 1))}
        </View>
      );
    }
  };

  return (
    <ScrollView style={styles.container}>
      {fileTree.map((node) => renderFileNode(node))}
    </ScrollView>
  );
};
```

### 8.6 Native Module Implementation

#### 8.6.1 Editor Native Module (Swift)

```swift
import React
import MonacoEditor

@objc(EditorModule)
class EditorModule: NSObject {

  @objc(readFile:resolver:rejecter:)
  func readFile(_ path: String, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    do {
      let content = try String(contentsOfFile: path, encoding: .utf8)
      resolve(content)
    } catch {
      reject("READ_ERROR", "Failed to read file", error)
    }
  }

  @objc(writeFile:content:resolver:rejecter:)
  func writeFile(_ path: String, content: String, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    do {
      try content.write(toFile: path, atomically: true, encoding: .utf8)
      resolve(nil)
    } catch {
      reject("WRITE_ERROR", "Failed to write file", error)
    }
  }

  @objc(getCompletions:resolver:rejecter:)
  func getCompletions(_ params: [String: Any], resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    // Implement completion logic
    let completions: [[String: Any]] = []
    resolve(completions)
  }

  @objc static func requiresMainQueueSetup() -> Bool {
    return false
  }
}
```

#### 8.6.2 Go Runtime Native Module (Swift)

```swift
import React
import GoRuntime

@objc(GoRuntimeModule)
class GoRuntimeModule: NSObject {

  @objc(runCode:resolver:rejecter:)
  func runCode(_ code: String, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let result = try GoRuntime.run(code)
        DispatchQueue.main.async {
          resolve(result)
        }
      } catch {
        DispatchQueue.main.async {
          reject("RUN_ERROR", "Failed to run code", error)
        }
      }
    }
  }

  @objc(buildProject:resolver:rejecter:)
  func buildProject(_ projectPath: String, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let result = try GoRuntime.build(projectPath)
        DispatchQueue.main.async {
          resolve(result)
        }
      } catch {
        DispatchQueue.main.async {
          reject("BUILD_ERROR", "Failed to build project", error)
        }
      }
    }
  }

  @objc static func requiresMainQueueSetup() -> Bool {
    return false
  }
}
```

#### 8.6.3 Terminal Native Module (Swift)

```swift
import React
import SwiftTerm

@objc(TerminalModule)
class TerminalModule: NSObject {

  private var sessions: [String: TerminalView] = [:]

  @objc(createSession:resolver:rejecter:)
  func createSession(_ sessionId: String, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    let terminal = TerminalView()
    sessions[sessionId] = terminal
    resolve(nil)
  }

  @objc(write:toSession:resolver:rejecter:)
  func write(_ data: String, toSession sessionId: String, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    guard let terminal = sessions[sessionId] else {
      reject("SESSION_NOT_FOUND", "Session not found", nil)
      return
    }

    terminal.write(data)
    resolve(nil)
  }

  @objc(readFromSession:resolver:rejecter:)
  func readFromSession(_ sessionId: String, resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    guard let terminal = sessions[sessionId] else {
      reject("SESSION_NOT_FOUND", "Session not found", nil)
      return
    }

    let output = terminal.getOutput()
    resolve(output)
  }

  @objc static func requiresMainQueueSetup() -> Bool {
    return false
  }
}
```

### 8.7 Go Runtime Architecture

#### 8.7.1 Go Mobile Integration

```go
// Package main provides the Go runtime for iOS
package main

import (
    "fmt"
    "os"
    "os/exec"
    "path/filepath"
)

// Run executes Go code and returns the result
func Run(code string) (string, error) {
    // Create temporary file
    tmpDir, err := os.MkdirTemp("", "gorun")
    if err != nil {
        return "", err
    }
    defer os.RemoveAll(tmpDir)

    tmpFile := filepath.Join(tmpDir, "main.go")
    if err := os.WriteFile(tmpFile, []byte(code), 0644); err != nil {
        return "", err
    }

    // Run the code
    cmd := exec.Command("go", "run", tmpFile)
    output, err := cmd.CombinedOutput()
    if err != nil {
        return string(output), err
    }

    return string(output), nil
}

// Build compiles a Go project
func Build(projectPath string) (string, error) {
    cmd := exec.Command("go", "build", "-o", "app", projectPath)
    output, err := cmd.CombinedOutput()
    if err != nil {
        return string(output), err
    }

    return "Build successful", nil
}

// Test runs tests for a Go project
func Test(projectPath string) (string, error) {
    cmd := exec.Command("go", "test", projectPath)
    output, err := cmd.CombinedOutput()
    if err != nil {
        return string(output), err
    }

    return string(output), nil
}

func main() {
    // This is required for Go Mobile
}
```

#### 8.7.2 Go Mobile Build

```bash
# Build Go framework for iOS
gomobile bind -target ios -o GoRuntime.framework ./pkg/runtime

# Build Go framework for iOS Simulator
gomobile bind -target ios -simulator -o GoRuntime.framework ./pkg/runtime
```

### 8.8 Performance Optimization

#### 8.8.1 Editor Performance

| Optimization | Technique | Impact |
|--------------|-----------|--------|
| Lazy Loading | Load files on demand | Reduces memory |
| Virtual Scrolling | Render only visible lines | Improves scroll performance |
| Debouncing | Debounce input events | Reduces CPU usage |
| Web Workers | Run diagnostics in background | Improves responsiveness |
| Caching | Cache parsed AST | Reduces parsing time |

#### 8.8.2 Terminal Performance

| Optimization | Technique | Impact |
|--------------|-----------|--------|
| Batch Updates | Batch terminal updates | Reduces rendering overhead |
| Throttling | Throttle output rendering | Improves performance |
| Buffering | Buffer output | Reduces draw calls |
| Lazy Rendering | Render only visible lines | Improves scroll performance |

#### 8.8.3 Go Runtime Performance

| Optimization | Technique | Impact |
|--------------|-----------|--------|
| Compilation Cache | Cache compiled binaries | Reduces build time |
| Incremental Build | Use Go's incremental build | Faster builds |
| Parallel Execution | Run tests in parallel | Faster test execution |
| Memory Management | Optimize Go memory usage | Reduces memory footprint |

### 8.9 Security Architecture

#### 8.9.1 Code Execution Security

```swift
class CodeExecutionSecurity {
    static func validateCode(_ code: String) throws {
        // Check for dangerous operations
        let dangerousPatterns = [
            "os.Exec",
            "exec.Command",
            "syscall.",
            "unsafe.",
        ]

        for pattern in dangerousPatterns {
            if code.contains(pattern) {
                throw SecurityError.dangerousOperation(pattern)
            }
        }
    }

    static func sandboxExecution(_ code: String) throws {
        // Validate code before execution
        try validateCode(code)

        // Execute in sandboxed environment
        // ...
    }
}
```

#### 8.9.2 File System Security

```swift
class FileSystemSecurity {
    static func validatePath(_ path: String) throws {
        // Ensure path is within app sandbox
        let appContainer = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.codex.app")

        guard path.hasPrefix(appContainer?.path ?? "") else {
            throw SecurityError.invalidPath(path)
        }
    }

    static func sanitizePath(_ path: String) -> String {
        // Remove any path traversal attempts
        return path.replacingOccurrences(of: "..", with: "")
    }
}
```

### 8.10 Testing Architecture

#### 8.10.1 Unit Testing

```typescript
// Editor service unit tests
describe('EditorService', () => {
  it('should open file successfully', async () => {
    const service = new EditorServiceImpl();
    await service.openFile('/path/to/file.go');
    expect(store.dispatch).toHaveBeenCalledWith(
      editorActions.openFile({ path: '/path/to/file.go', content: '...' })
    );
  });

  it('should handle file read errors', async () => {
    const service = new EditorServiceImpl();
    await expect(service.openFile('/invalid/path')).rejects.toThrow();
  });
});
```

#### 8.10.2 Integration Testing

```typescript
// End-to-end tests
describe('Editor Flow', () => {
  it('should complete edit-save-run flow', async () => {
    // Open file
    await editorService.openFile('/test/main.go');

    // Edit file
    await editorService.saveFile('/test/main.go', 'package main\n\nfunc main() {}');

    // Run code
    const result = await goRuntime.runCode('package main\n\nfunc main() {}');

    expect(result.success).toBe(true);
  });
});
```

#### 8.10.3 Native Module Testing

```swift
// Editor module tests
class EditorModuleTests: XCTestCase {
  var module: EditorModule!

  override func setUp() {
    module = EditorModule()
  }

  func testReadFile() {
    let expectation = self.expectation(description: "Read file")

    module.readFile("/tmp/test.go") { result in
      XCTAssertNotNil(result)
      expectation.fulfill()
    }

    waitForExpectations(timeout: 1.0)
  }
}
```

### 8.11 Deployment Architecture

#### 8.11.1 Build Process

```bash
# Install dependencies
yarn install
cd ios && pod install

# Build for development
yarn react-native run-ios

# Build for production
yarn react-native build-ios --mode Release
```

#### 8.11.2 Release Process

```bash
# Increment version
npm version patch

# Build for App Store
yarn react-native build-ios --mode Release

# Upload to TestFlight
xcrun altool --upload-app --type ios --file ./build/Codex.ipa

# Submit to App Store
# Use App Store Connect or Fastlane
```

### 8.12 Monitoring and Analytics

#### 8.12.1 Error Tracking

```typescript
// Initialize error tracking
import * as Sentry from '@sentry/react-native';

Sentry.init({
  dsn: 'YOUR_SENTRY_DSN',
  environment: __DEV__ ? 'development' : 'production',
});
```

#### 8.12.2 Analytics

```typescript
// Track user actions
import analytics from '@segment/analytics-react-native';

analytics.track('Code Executed', {
  language: 'go',
  success: true,
  executionTime: 1234,
});
```

#### 8.12.3 Performance Monitoring

```typescript
// Monitor performance
import { Performance } from 'react-native-performance';

const trace = Performance.startTrace('code_execution');

try {
  await goRuntime.runCode(code);
} finally {
  trace.stop();
}
```

---

## 9. Terminal Core Design

### 9.1 Terminal Architecture Overview

The terminal module provides a command-line interface for Go development operations. Due to iOS sandbox limitations, we implement a custom command runtime rather than a full Linux shell emulation.

### 9.2 Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    Terminal UI Layer                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  xterm.js    │  │  Input       │  │  Output      │      │
│  │  Renderer    │  │  Handler     │  │  Buffer      │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                  Terminal Command Layer                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  Command     │  │  Parser      │  │  Executor    │      │
│  │  Registry    │  │              │  │              │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                   Go Runtime Layer                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  File Ops    │  │  Go Build    │  │  Go Run      │      │
│  │  Commands    │  │  Commands    │  │  Commands    │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                    iOS File System                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  App         │  │  App Groups  │  │  Files       │      │
│  │  Container   │  │  Shared      │  │  App         │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

### 9.3 Terminal Emulation

#### 9.3.1 xterm.js Integration

```typescript
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import { WebLinksAddon } from 'xterm-addon-web-links';

class TerminalEmulator {
  private terminal: Terminal;
  private fitAddon: FitAddon;
  private webLinksAddon: WebLinksAddon;

  constructor(container: HTMLElement) {
    this.terminal = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#1e1e1e',
        foreground: '#d4d4d4',
        cursor: '#ffffff',
      },
    });

    this.fitAddon = new FitAddon();
    this.terminal.loadAddon(this.fitAddon);

    this.webLinksAddon = new WebLinksAddon();
    this.terminal.loadAddon(this.webLinksAddon);

    this.terminal.open(container);
    this.fitAddon.fit();

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    this.terminal.onData((data) => {
      this.handleInput(data);
    });

    this.terminal.onResize((size) => {
      this.handleResize(size);
    });
  }

  public write(data: string): void {
    this.terminal.write(data);
  }

  public writeln(data: string): void {
    this.terminal.writeln(data);
  }

  public clear(): void {
    this.terminal.clear();
  }

  public resize(): void {
    this.fitAddon.fit();
  }

  private handleInput(data: string): void {
    // Handle user input
    this.commandHandler.handleInput(data);
  }

  private handleResize(size: { cols: number; rows: number }): void {
    // Handle terminal resize
    this.commandHandler.handleResize(size);
  }
}
```

#### 9.3.2 ANSI Escape Sequence Support

```typescript
class ANSIParser {
  private static readonly ANSI_ESCAPE = '\x1b[';
  private static readonly ANSI_RESET = '\x1b[0m';

  static parse(text: string): ParsedText {
    const result: ParsedText = {
      text: '',
      styles: [],
    };

    let i = 0;
    while (i < text.length) {
      if (text.startsWith(this.ANSI_ESCAPE, i)) {
        const end = text.indexOf('m', i);
        if (end !== -1) {
          const codes = text.substring(i + 2, end).split(';');
          this.applyStyles(result, codes);
          i = end + 1;
        } else {
          i++;
        }
      } else {
        result.text += text[i];
        i++;
      }
    }

    return result;
  }

  private static applyStyles(result: ParsedText, codes: string[]): void {
    for (const code of codes) {
      const num = parseInt(code, 10);
      switch (num) {
        case 0: // Reset
          result.styles = [];
          break;
        case 1: // Bold
          result.styles.push('bold');
          break;
        case 4: // Underline
          result.styles.push('underline');
          break;
        // ... more codes
      }
    }
  }
}
```

### 9.4 Command System

#### 9.4.1 Command Registry

```typescript
interface Command {
  name: string;
  description: string;
  usage: string;
  execute: (args: string[]) => Promise<CommandResult>;
  autocomplete?: (partial: string) => string[];
}

class CommandRegistry {
  private commands: Map<string, Command> = new Map();

  register(command: Command): void {
    this.commands.set(command.name, command);
  }

  get(name: string): Command | undefined {
    return this.commands.get(name);
  }

  getAll(): Command[] {
    return Array.from(this.commands.values());
  }

  autocomplete(partial: string): string[] {
    const results: string[] = [];
    for (const [name, command] of this.commands) {
      if (name.startsWith(partial)) {
        results.push(name);
        if (command.autocomplete) {
          results.push(...command.autocomplete(partial));
        }
      }
    }
    return results;
  }
}
```

#### 9.4.2 Command Parser

```typescript
class CommandParser {
  parse(input: string): ParsedCommand {
    const tokens = this.tokenize(input);
    if (tokens.length === 0) {
      return { command: '', args: [] };
    }

    return {
      command: tokens[0],
      args: tokens.slice(1),
    };
  }

  private tokenize(input: string): string[] {
    const tokens: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < input.length; i++) {
      const char = input[i];

      if (char === '"' || char === "'") {
        inQuotes = !inQuotes;
      } else if (char === ' ' && !inQuotes) {
        if (current) {
          tokens.push(current);
          current = '';
        }
      } else {
        current += char;
      }
    }

    if (current) {
      tokens.push(current);
    }

    return tokens;
  }
}
```

#### 9.4.3 Command Executor

```typescript
class CommandExecutor {
  constructor(
    private registry: CommandRegistry,
    private terminal: TerminalEmulator
  ) {}

  async execute(input: string): Promise<void> {
    const parser = new CommandParser();
    const parsed = parser.parse(input);

    if (!parsed.command) {
      return;
    }

    const command = this.registry.get(parsed.command);
    if (!command) {
      this.terminal.writeln(`Command not found: ${parsed.command}`);
      return;
    }

    try {
      const result = await command.execute(parsed.args);
      this.displayResult(result);
    } catch (error) {
      this.terminal.writeln(`Error: ${error.message}`);
    }
  }

  private displayResult(result: CommandResult): void {
    if (result.stdout) {
      this.terminal.writeln(result.stdout);
    }
    if (result.stderr) {
      this.terminal.writeln(`\x1b[31m${result.stderr}\x1b[0m`);
    }
    this.terminal.writeln(`Exit code: ${result.exitCode}`);
  }
}
```

### 9.5 Built-in Commands

#### 9.5.1 File System Commands

```typescript
// ls command
const lsCommand: Command = {
  name: 'ls',
  description: 'List directory contents',
  usage: 'ls [path]',
  execute: async (args: string[]) => {
    const path = args[0] || '.';
    const files = await fileService.listFiles(path);

    let output = '';
    for (const file of files) {
      const prefix = file.isDirectory ? 'd' : '-';
      const permissions = file.permissions || 'rwxrwxrwx';
      const size = file.size || 0;
      const name = file.name;

      output += `${prefix}${permissions} ${size.toString().padStart(8)} ${name}\n`;
    }

    return { stdout: output, exitCode: 0 };
  },
  autocomplete: (partial: string) => {
    return fileService.suggestPaths(partial);
  },
};

// cd command
const cdCommand: Command = {
  name: 'cd',
  description: 'Change directory',
  usage: 'cd [path]',
  execute: async (args: string[]) => {
    const path = args[0] || '~';
    await fileService.changeDirectory(path);
    return { stdout: '', exitCode: 0 };
  },
  autocomplete: (partial: string) => {
    return fileService.suggestPaths(partial);
  },
};

// pwd command
const pwdCommand: Command = {
  name: 'pwd',
  description: 'Print working directory',
  usage: 'pwd',
  execute: async () => {
    const path = await fileService.getCurrentDirectory();
    return { stdout: path, exitCode: 0 };
  },
};

// mkdir command
const mkdirCommand: Command = {
  name: 'mkdir',
  description: 'Create directory',
  usage: 'mkdir [path]',
  execute: async (args: string[]) => {
    const path = args[0];
    if (!path) {
      return { stderr: 'Usage: mkdir [path]', exitCode: 1 };
    }

    await fileService.createDirectory(path);
    return { stdout: '', exitCode: 0 };
  },
};

// rm command
const rmCommand: Command = {
  name: 'rm',
  description: 'Remove file or directory',
  usage: 'rm [-r] [path]',
  execute: async (args: string[]) => {
    const recursive = args.includes('-r');
    const path = args.find(arg => !arg.startsWith('-'));

    if (!path) {
      return { stderr: 'Usage: rm [-r] [path]', exitCode: 1 };
    }

    await fileService.remove(path, recursive);
    return { stdout: '', exitCode: 0 };
  },
};

// cp command
const cpCommand: Command = {
  name: 'cp',
  description: 'Copy file or directory',
  usage: 'cp [source] [destination]',
  execute: async (args: string[]) => {
    if (args.length < 2) {
      return { stderr: 'Usage: cp [source] [destination]', exitCode: 1 };
    }

    const [source, destination] = args;
    await fileService.copy(source, destination);
    return { stdout: '', exitCode: 0 };
  },
};

// mv command
const mvCommand: Command = {
  name: 'mv',
  description: 'Move or rename file',
  usage: 'mv [source] [destination]',
  execute: async (args: string[]) => {
    if (args.length < 2) {
      return { stderr: 'Usage: mv [source] [destination]', exitCode: 1 };
    }

    const [source, destination] = args;
    await fileService.move(source, destination);
    return { stdout: '', exitCode: 0 };
  },
};

// cat command
const catCommand: Command = {
  name: 'cat',
  description: 'Display file contents',
  usage: 'cat [file]',
  execute: async (args: string[]) => {
    const path = args[0];
    if (!path) {
      return { stderr: 'Usage: cat [file]', exitCode: 1 };
    }

    const content = await fileService.readFile(path);
    return { stdout: content, exitCode: 0 };
  },
};
```

#### 9.5.2 Go Commands

```typescript
// go run command
const goRunCommand: Command = {
  name: 'go',
  description: 'Go toolchain commands',
  usage: 'go [command] [args...]',
  execute: async (args: string[]) => {
    const subCommand = args[0];

    switch (subCommand) {
      case 'run':
        return await goService.run(args.slice(1));
      case 'build':
        return await goService.build(args.slice(1));
      case 'test':
        return await goService.test(args.slice(1));
      case 'mod':
        return await goService.mod(args.slice(1));
      default:
        return {
          stderr: `Unknown go command: ${subCommand}`,
          exitCode: 1,
        };
    }
  },
  autocomplete: (partial: string) => {
    const goCommands = ['run', 'build', 'test', 'mod', 'get', 'install'];
    return goCommands.filter(cmd => cmd.startsWith(partial));
  },
};
```

#### 9.5.3 Utility Commands

```typescript
// clear command
const clearCommand: Command = {
  name: 'clear',
  description: 'Clear terminal screen',
  usage: 'clear',
  execute: async () => {
    return { stdout: '\x1b[2J\x1b[H', exitCode: 0 };
  },
};

// echo command
const echoCommand: Command = {
  name: 'echo',
  description: 'Display text',
  usage: 'echo [text]',
  execute: async (args: string[]) => {
    const text = args.join(' ');
    return { stdout: text, exitCode: 0 };
  },
};

// help command
const helpCommand: Command = {
  name: 'help',
  description: 'Display help information',
  usage: 'help [command]',
  execute: async (args: string[]) => {
    const registry = new CommandRegistry();
    // Register all commands...

    if (args.length === 0) {
      let output = 'Available commands:\n';
      for (const command of registry.getAll()) {
        output += `  ${command.name.padEnd(10)} - ${command.description}\n`;
      }
      return { stdout: output, exitCode: 0 };
    }

    const command = registry.get(args[0]);
    if (!command) {
      return { stderr: `Unknown command: ${args[0]}`, exitCode: 1 };
    }

    return {
      stdout: `Usage: ${command.usage}\n\n${command.description}`,
      exitCode: 0,
    };
  },
  autocomplete: (partial: string) => {
    const registry = new CommandRegistry();
    return registry.autocomplete(partial);
  },
};

// exit command
const exitCommand: Command = {
  name: 'exit',
  description: 'Exit terminal session',
  usage: 'exit',
  execute: async () => {
    return { stdout: 'Goodbye!', exitCode: 0 };
  },
};
```

### 9.6 Command History

```typescript
class CommandHistory {
  private history: string[] = [];
  private index: number = -1;
  private maxSize: number = 100;

  add(command: string): void {
    if (command.trim()) {
      this.history.push(command);
      if (this.history.length > this.maxSize) {
        this.history.shift();
      }
      this.index = this.history.length;
    }
  }

  getPrevious(): string | null {
    if (this.index > 0) {
      this.index--;
      return this.history[this.index];
    }
    return null;
  }

  getNext(): string | null {
    if (this.index < this.history.length - 1) {
      this.index++;
      return this.history[this.index];
    }
    this.index = this.history.length;
    return null;
  }

  search(pattern: string): string[] {
    return this.history.filter(cmd => cmd.includes(pattern));
  }

  clear(): void {
    this.history = [];
    this.index = -1;
  }
}
```

### 9.7 Tab Completion

```typescript
class TabCompletion {
  constructor(
    private registry: CommandRegistry,
    private history: CommandHistory
  ) {}

  complete(input: string, cursorPosition: number): CompletionResult {
    const beforeCursor = input.substring(0, cursorPosition);
    const afterCursor = input.substring(cursorPosition);

    // Find the word being completed
    const words = beforeCursor.split(/\s+/);
    const lastWord = words[words.length - 1];

    // Try command completion
    if (words.length === 1) {
      const commands = this.registry.autocomplete(lastWord);
      if (commands.length === 1) {
        return {
          completed: true,
          text: commands[0] + ' ' + afterCursor,
          cursorPosition: commands[0].length + 1,
        };
      } else if (commands.length > 1) {
        return {
          completed: false,
          suggestions: commands,
        };
      }
    }

    // Try argument completion
    const command = this.registry.get(words[0]);
    if (command && command.autocomplete) {
      const suggestions = command.autocomplete(lastWord);
      if (suggestions.length === 1) {
        return {
          completed: true,
          text: beforeCursor + suggestions[0] + ' ' + afterCursor,
          cursorPosition: beforeCursor.length + suggestions[0].length + 1,
        };
      } else if (suggestions.length > 1) {
        return {
          completed: false,
          suggestions: suggestions,
        };
      }
    }

    // Try history completion
    const historyMatches = this.history.search(lastWord);
    if (historyMatches.length === 1) {
      return {
        completed: true,
        text: historyMatches[0] + ' ' + afterCursor,
        cursorPosition: historyMatches[0].length + 1,
      };
    } else if (historyMatches.length > 1) {
      return {
        completed: false,
        suggestions: historyMatches,
      };
    }

    return { completed: false };
  }
}
```

### 9.8 Session Management

```typescript
interface TerminalSession {
  id: string;
  name: string;
  workingDirectory: string;
  history: CommandHistory;
  environment: Record<string, string>;
  createdAt: Date;
  lastActivity: Date;
}

class SessionManager {
  private sessions: Map<string, TerminalSession> = new Map();
  private activeSession: string | null = null;

  create(name: string): TerminalSession {
    const session: TerminalSession = {
      id: this.generateId(),
      name,
      workingDirectory: '/',
      history: new CommandHistory(),
      environment: this.getDefaultEnvironment(),
      createdAt: new Date(),
      lastActivity: new Date(),
    };

    this.sessions.set(session.id, session);
    this.activeSession = session.id;

    return session;
  }

  get(id: string): TerminalSession | undefined {
    return this.sessions.get(id);
  }

  getActive(): TerminalSession | undefined {
    if (this.activeSession) {
      return this.sessions.get(this.activeSession);
    }
    return undefined;
  }

  setActive(id: string): void {
    if (this.sessions.has(id)) {
      this.activeSession = id;
    }
  }

  close(id: string): void {
    this.sessions.delete(id);
    if (this.activeSession === id) {
      this.activeSession = null;
    }
  }

  getAll(): TerminalSession[] {
    return Array.from(this.sessions.values());
  }

  private generateId(): string {
    return `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private getDefaultEnvironment(): Record<string, string> {
    return {
      PATH: '/usr/local/bin:/usr/bin:/bin',
      HOME: '/',
      TERM: 'xterm-256color',
      LANG: 'en_US.UTF-8',
    };
  }
}
```

### 9.9 Output Buffering

```typescript
class OutputBuffer {
  private buffer: string[] = [];
  private maxSize: number = 10000;
  private maxLineLength: number = 1000;

  write(data: string): void {
    // Split data into lines
    const lines = data.split('\n');

    for (const line of lines) {
      // Truncate long lines
      const truncated = line.length > this.maxLineLength
        ? line.substring(0, this.maxLineLength) + '...'
        : line;

      this.buffer.push(truncated);

      // Enforce max size
      if (this.buffer.length > this.maxSize) {
        this.buffer.shift();
      }
    }
  }

  read(count?: number): string {
    if (count) {
      return this.buffer.slice(-count).join('\n');
    }
    return this.buffer.join('\n');
  }

  clear(): void {
    this.buffer = [];
  }

  getSize(): number {
    return this.buffer.length;
  }
}
```

### 9.10 Performance Optimization

#### 9.10.1 Batch Rendering

```typescript
class BatchRenderer {
  private buffer: string[] = [];
  private timer: NodeJS.Timeout | null = null;
  private delay: number = 16; // ~60fps

  write(data: string): void {
    this.buffer.push(data);

    if (!this.timer) {
      this.timer = setTimeout(() => {
        this.flush();
      }, this.delay);
    }
  }

  private flush(): void {
    if (this.buffer.length > 0) {
      const data = this.buffer.join('');
      this.terminal.write(data);
      this.buffer = [];
    }
    this.timer = null;
  }
}
```

#### 9.10.2 Virtual Scrolling

```typescript
class VirtualScroller {
  private visibleLines: number = 100;
  private bufferSize: number = 1000;
  private buffer: string[] = [];
  private scrollTop: number = 0;

  addLine(line: string): void {
    this.buffer.push(line);

    // Enforce buffer size
    if (this.buffer.length > this.bufferSize) {
      this.buffer.shift();
    }
  }

  getVisibleLines(): string[] {
    const start = Math.max(0, this.scrollTop);
    const end = Math.min(this.buffer.length, start + this.visibleLines);
    return this.buffer.slice(start, end);
  }

  scroll(delta: number): void {
    this.scrollTop = Math.max(0, Math.min(this.buffer.length - this.visibleLines, this.scrollTop + delta));
  }
}
```

### 9.11 Security Considerations

#### 9.11.1 Command Validation

```typescript
class CommandValidator {
  private static readonly DANGEROUS_COMMANDS = [
    'rm -rf /',
    'mkfs',
    'dd',
    'chmod 777',
  ];

  static validate(command: string): ValidationResult {
    // Check for dangerous commands
    for (const dangerous of this.DANGEROUS_COMMANDS) {
      if (command.includes(dangerous)) {
        return {
          valid: false,
          reason: `Dangerous command detected: ${dangerous}`,
        };
      }
    }

    // Check for path traversal
    if (command.includes('../')) {
      return {
        valid: false,
        reason: 'Path traversal not allowed',
      };
    }

    return { valid: true };
  }
}
```

#### 9.11.2 Path Sanitization

```typescript
class PathSanitizer {
  static sanitize(path: string): string {
    // Remove path traversal
    let sanitized = path.replace(/\.\./g, '');

    // Resolve relative paths
    sanitized = sanitized.replace(/^\.\//, '');

    // Ensure absolute path starts with /
    if (!sanitized.startsWith('/')) {
      sanitized = '/' + sanitized;
    }

    return sanitized;
  }

  static validate(path: string): boolean {
    // Check for path traversal
    if (path.includes('..')) {
      return false;
    }

    // Check for absolute path outside sandbox
    if (path.startsWith('/') && !path.startsWith('/var/mobile/Containers/')) {
      return false;
    }

    return true;
  }
}
```

### 9.12 Terminal Summary

| Component | Technology | Purpose |
|-----------|------------|---------|
| Emulation | xterm.js | Terminal rendering |
| Command System | Custom TypeScript | Command execution |
| File Operations | React Native FS | File system access |
| Go Runtime | Go Mobile | Go code execution |
| History | Custom TypeScript | Command history |
| Completion | Custom TypeScript | Tab completion |
| Sessions | Custom TypeScript | Session management |

**Key Features**:
- VT100/ANSI escape sequence support
- Command history and completion
- Multiple sessions
- File operations
- Go toolchain integration
- Security validation

**Performance Optimizations**:
- Batch rendering
- Virtual scrolling
- Output buffering
- Lazy loading

**Security Features**:
- Command validation
- Path sanitization
- Sandbox enforcement
- No system access

---

## 10. Go IDE Strategy

### 10.1 Go IDE Architecture Overview

The Go IDE module provides a complete development environment for Go programming, including code editing, compilation, debugging, and testing.

### 10.2 Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    IDE UI Layer                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  Monaco      │  │  Problem     │  │  Test        │      │
│  │  Editor      │  │  View        │  │  Runner      │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                  IDE Services Layer                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  Editor      │  │  LSP         │  │  Build       │      │
│  │  Service     │  │  Service     │  │  Service     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                  Language Server Protocol                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  gopls       │  │  Completion  │  │  Diagnostics │      │
│  │  Server      │  │  Provider    │  │  Provider    │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                   Go Runtime Layer                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  Go          │  │  Go          │  │  Go          │      │
│  │  Compiler    │  │  Linker      │  │  Runtime     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                    iOS File System                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  Project     │  │  Cache       │  │  Temp        │      │
│  │  Files       │  │  Storage     │  │  Files       │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

### 10.3 Editor Integration

#### 10.3.1 Monaco Editor Setup

```typescript
import * as monaco from 'monaco-editor';

class GoEditor {
  private editor: monaco.editor.IStandaloneCodeEditor | null = null;
  private model: monaco.editor.ITextModel | null = null;

  constructor(container: HTMLElement) {
    this.setupMonaco();
    this.createEditor(container);
    this.setupGoLanguage();
  }

  private setupMonaco(): void {
    // Configure Monaco
    monaco.editor.setTheme('vs-dark');

    // Register Go language
    monaco.languages.register({ id: 'go' });

    // Set up Go language configuration
    monaco.languages.setLanguageConfiguration('go', {
      comments: {
        lineComment: '//',
        blockComment: ['/*', '*/'],
      },
      brackets: [
        ['{', '}'],
        ['[', ']'],
        ['(', ')'],
      ],
      autoClosingPairs: [
        { open: '{', close: '}' },
        { open: '[', close: ']' },
        { open: '(', close: ')' },
        { open: '"', close: '"' },
        { open: "'", close: "'" },
        { open: '`', close: '`' },
      ],
      surroundingPairs: [
        { open: '{', close: '}' },
        { open: '[', close: ']' },
        { open: '(', close: ')' },
        { open: '"', close: '"' },
        { open: "'", close: "'" },
        { open: '`', close: '`' },
      ],
    });
  }

  private createEditor(container: HTMLElement): void {
    this.editor = monaco.editor.create(container, {
      value: '',
      language: 'go',
      theme: 'vs-dark',
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      minimap: { enabled: false },
      lineNumbers: 'on',
      scrollBeyondLastLine: false,
      automaticLayout: true,
      tabSize: 4,
      insertSpaces: true,
      wordWrap: 'on',
      formatOnPaste: true,
      formatOnType: true,
    });
  }

  private setupGoLanguage(): void {
    // Set up Go language features
    this.setupCompletion();
    this.setupDiagnostics();
    this.setupFormatting();
  }

  public setContent(content: string): void {
    if (this.editor) {
      this.editor.setValue(content);
    }
  }

  public getContent(): string {
    return this.editor?.getValue() || '';
  }

  public dispose(): void {
    this.editor?.dispose();
    this.model?.dispose();
  }
}
```

#### 10.3.2 Syntax Highlighting

```typescript
class GoSyntaxHighlighter {
  private static readonly KEYWORDS = [
    'break', 'case', 'chan', 'const', 'continue', 'default',
    'defer', 'else', 'fallthrough', 'for', 'func', 'go',
    'goto', 'if', 'import', 'interface', 'map', 'package',
    'range', 'return', 'select', 'struct', 'switch', 'type',
    'var',
  ];

  private static readonly TYPES = [
    'bool', 'byte', 'complex64', 'complex128', 'error', 'float32',
    'float64', 'int', 'int8', 'int16', 'int32', 'int64', 'rune',
    'string', 'uint', 'uint8', 'uint16', 'uint32', 'uint64',
    'uintptr',
  ];

  private static readonly FUNCTIONS = [
    'append', 'cap', 'close', 'complex', 'copy', 'delete',
    'imag', 'len', 'make', 'new', 'panic', 'print', 'println',
    'real', 'recover',
  ];

  static register(): void {
    monaco.languages.register({ id: 'go' });

    monaco.languages.setMonarchTokensProvider('go', {
      keywords: this.KEYWORDS,
      types: this.TYPES,
      functions: this.FUNCTIONS,

      tokenizer: {
        root: [
          [/[a-z_$][\w$]*/, {
            cases: {
              '@keywords': 'keyword',
              '@types': 'type',
              '@functions': 'type.identifier',
              '@default': 'identifier',
            },
          }],
          [/[A-Z][\w\$]*/, 'type.identifier'],
          { include: '@whitespace' },
          [/\/\/.*$/, 'comment'],
          [/\/\*/, 'comment', '@comment'],
          [/[{}()\[\]]/, '@brackets'],
          [/@"(?:\\.|[^"\\])*"/g, 'string.invalid'],
          [/"(?:\\.|[^"\\])*"/, 'string'],
          [/`(?:\\.|[^`\\])*`/, 'string'],
          [/\d*\.\d+([eE][\-+]?\d+)?/, 'number.float'],
          [/0[xX][0-9a-fA-F]+/, 'number.hex'],
          [/\d+/, 'number'],
          [/[+\-=%&|^~<>!*/]/, 'operators'],
        ],
        comment: [
          [/[^\/*]+/, 'comment'],
          [/\/\*/, 'comment', '@push'],
          ['\\*/', 'comment', '@pop'],
          [/[\/*]/, 'comment'],
        ],
        whitespace: [
          [/[ \t\r\n]+/, 'white'],
        ],
      },
    });
  }
}
```

### 10.4 Language Server Protocol (LSP)

#### 10.4.1 gopls Integration

```typescript
class GoplsClient {
  private server: GoplsServer | null = null;
  private capabilities: ServerCapabilities | null = null;

  async initialize(): Promise<void> {
    this.server = await this.startServer();
    this.capabilities = await this.server.initialize({
      processId: process.pid,
      rootPath: this.getProjectRoot(),
      capabilities: this.getClientCapabilities(),
    });
  }

  private async startServer(): Promise<GoplsServer> {
    // Start gopls server
    const server = new GoplsServer();
    await server.start();

    return server;
  }

  private getProjectRoot(): string {
    // Return project root path
    return '/path/to/project';
  }

  private getClientCapabilities(): ClientCapabilities {
    return {
      textDocumentSync: 2,
      completionProvider: {
        triggerCharacters: ['.'],
      },
      hoverProvider: true,
      signatureHelpProvider: {
        triggerCharacters: ['(', ','],
      },
      definitionProvider: true,
      typeDefinitionProvider: true,
      implementationProvider: true,
      referencesProvider: true,
      documentHighlightProvider: true,
      documentSymbolProvider: true,
      workspaceSymbolProvider: true,
      codeActionProvider: true,
      codeLensProvider: {
        resolveProvider: true,
      },
      documentFormattingProvider: true,
      documentRangeFormattingProvider: true,
      documentOnTypeFormattingProvider: {
        firstTriggerCharacter: '}',
        moreTriggerCharacter: ['\n'],
      },
      renameProvider: true,
      documentLinkProvider: {
        resolveProvider: true,
      },
      executeCommandProvider: {
        commands: ['gopls.add_import', 'gopls.go_to_definition'],
      },
    };
  }

  async getCompletions(params: CompletionParams): Promise<CompletionItem[]> {
    if (!this.server) {
      return [];
    }

    return await this.server.completions(params);
  }

  async getHover(params: HoverParams): Promise<Hover | null> {
    if (!this.server) {
      return null;
    }

    return await this.server.hover(params);
  }

  async getSignatureHelp(params: SignatureHelpParams): Promise<SignatureHelp | null> {
    if (!this.server) {
      return null;
    }

    return await this.server.signatureHelp(params);
  }

  async getDefinition(params: DefinitionParams): Promise<Location[] | null> {
    if (!this.server) {
      return null;
    }

    return await this.server.definition(params);
  }

  async getDiagnostics(params: DidChangeTextDocumentParams): Promise<Diagnostic[]> {
    if (!this.server) {
      return [];
    }

    return await this.server.diagnostics(params);
  }

  async formatDocument(params: DocumentFormattingParams): Promise<TextEdit[]> {
    if (!this.server) {
      return [];
    }

    return await this.server.formatting(params);
  }

  async dispose(): Promise<void> {
    if (this.server) {
      await this.server.shutdown();
      await this.server.exit();
      this.server = null;
    }
  }
}
```

#### 10.4.2 Completion Provider

```typescript
class CompletionProvider {
  constructor(private client: GoplsClient) {}

  async provideCompletionItems(
    model: monaco.editor.ITextModel,
    position: monaco.Position
  ): Promise<monaco.languages.CompletionList> {
    const params: CompletionParams = {
      textDocument: {
        uri: model.uri.toString(),
      },
      position: {
        line: position.lineNumber - 1,
        character: position.column - 1,
      },
    };

    const completions = await this.client.getCompletions(params);

    return {
      suggestions: completions.map(item => this.convertCompletion(item)),
    };
  }

  private convertCompletion(item: CompletionItem): monaco.languages.CompletionItem {
    return {
      label: item.label,
      kind: this.convertKind(item.kind),
      detail: item.detail,
      documentation: item.documentation,
      insertText: item.insertText || item.label,
      insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
      sortText: item.sortText,
      filterText: item.filterText,
      additionalTextEdits: item.additionalTextEdits?.map(edit => ({
        range: this.convertRange(edit.range),
        text: edit.newText,
      })),
    };
  }

  private convertKind(kind: CompletionItemKind): monaco.languages.CompletionItemKind {
    const mapping: Record<CompletionItemKind, monaco.languages.CompletionItemKind> = {
      [CompletionItemKind.Text]: monaco.languages.CompletionItemKind.Text,
      [CompletionItemKind.Method]: monaco.languages.CompletionItemKind.Method,
      [CompletionItemKind.Function]: monaco.languages.CompletionItemKind.Function,
      [CompletionItemKind.Constructor]: monaco.languages.CompletionItemKind.Constructor,
      [CompletionItemKind.Field]: monaco.languages.CompletionItemKind.Field,
      [CompletionItemKind.Variable]: monaco.languages.CompletionItemKind.Variable,
      [CompletionItemKind.Class]: monaco.languages.CompletionItemKind.Class,
      [CompletionItemKind.Interface]: monaco.languages.CompletionItemKind.Interface,
      [CompletionItemKind.Module]: monaco.languages.CompletionItemKind.Module,
      [CompletionItemKind.Property]: monaco.languages.CompletionItemKind.Property,
      [CompletionItemKind.Unit]: monaco.languages.CompletionItemKind.Unit,
      [CompletionItemKind.Value]: monaco.languages.CompletionItemKind.Value,
      [CompletionItemKind.Enum]: monaco.languages.CompletionItemKind.Enum,
      [CompletionItemKind.Keyword]: monaco.languages.CompletionItemKind.Keyword,
      [CompletionItemKind.Snippet]: monaco.languages.CompletionItemKind.Snippet,
      [CompletionItemKind.Color]: monaco.languages.CompletionItemKind.Color,
      [CompletionItemKind.File]: monaco.languages.CompletionItemKind.File,
      [CompletionItemKind.Reference]: monaco.languages.CompletionItemKind.Reference,
      [CompletionItemKind.Folder]: monaco.languages.CompletionItemKind.Folder,
      [CompletionItemKind.Struct]: monaco.languages.CompletionItemKind.Struct,
    };

    return mapping[kind] || monaco.languages.CompletionItemKind.Text;
  }

  private convertRange(range: Range): monaco.IRange {
    return {
      startLineNumber: range.start.line + 1,
      startColumn: range.start.character + 1,
      endLineNumber: range.end.line + 1,
      endColumn: range.end.character + 1,
    };
  }
}
```

#### 10.4.3 Diagnostics Provider

```typescript
class DiagnosticsProvider {
  private diagnostics: Map<string, monaco.editor.IMarkerData[]> = new Map();

  constructor(private client: GoplsClient) {}

  async updateDiagnostics(model: monaco.editor.ITextModel): Promise<void> {
    const params: DidChangeTextDocumentParams = {
      textDocument: {
        uri: model.uri.toString(),
        version: model.getVersionId(),
      },
      contentChanges: [],
    };

    const diagnostics = await this.client.getDiagnostics(params);
    const markerData = diagnostics.map(d => this.convertDiagnostic(d));

    this.diagnostics.set(model.uri.toString(), markerData);
    monaco.editor.setModelMarkers(model, 'go', markerData);
  }

  private convertDiagnostic(diagnostic: Diagnostic): monaco.editor.IMarkerData {
    return {
      severity: this.convertSeverity(diagnostic.severity),
      message: diagnostic.message,
      startLineNumber: diagnostic.range.start.line + 1,
      startColumn: diagnostic.range.start.character + 1,
      endLineNumber: diagnostic.range.end.line + 1,
      endColumn: diagnostic.range.end.character + 1,
      code: diagnostic.code?.toString(),
      source: diagnostic.source,
    };
  }

  private convertSeverity(severity: DiagnosticSeverity): monaco.MarkerSeverity {
    const mapping: Record<DiagnosticSeverity, monaco.MarkerSeverity> = {
      [DiagnosticSeverity.Error]: monaco.MarkerSeverity.Error,
      [DiagnosticSeverity.Warning]: monaco.MarkerSeverity.Warning,
      [DiagnosticSeverity.Information]: monaco.MarkerSeverity.Info,
      [DiagnosticSeverity.Hint]: monaco.MarkerSeverity.Hint,
    };

    return mapping[severity] || monaco.MarkerSeverity.Info;
  }

  getDiagnostics(uri: string): monaco.editor.IMarkerData[] {
    return this.diagnostics.get(uri) || [];
  }
}
```

### 10.5 Build System

#### 10.5.1 Go Build Service

```typescript
class GoBuildService {
  async build(projectPath: string, options: BuildOptions): Promise<BuildResult> {
    const startTime = Date.now();

    try {
      // Prepare build command
      const args = this.prepareBuildArgs(options);

      // Execute build
      const result = await this.executeBuild(projectPath, args);

      const duration = Date.now() - startTime;

      return {
        success: result.exitCode === 0,
        output: result.stdout,
        errors: result.stderr,
        duration,
        binaryPath: options.output,
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        errors: error.message,
        duration: Date.now() - startTime,
      };
    }
  }

  private prepareBuildArgs(options: BuildOptions): string[] {
    const args = ['build'];

    if (options.output) {
      args.push('-o', options.output);
    }

    if (options.tags) {
      args.push('-tags', options.tags);
    }

    if (options.race) {
      args.push('-race');
    }

    if (options.verbose) {
      args.push('-v');
    }

    args.push('.');

    return args;
  }

  private async executeBuild(projectPath: string, args: string[]): Promise<ExecutionResult> {
    // Use Go runtime native module
    const goRuntime = NativeModules.GoRuntime;

    return await goRuntime.executeCommand({
      command: 'go',
      args,
      cwd: projectPath,
    });
  }

  async run(projectPath: string, options: RunOptions): Promise<RunResult> {
    const buildResult = await this.build(projectPath, {
      ...options,
      output: '/tmp/app',
    });

    if (!buildResult.success) {
      return {
        success: false,
        output: '',
        errors: buildResult.errors,
        duration: buildResult.duration,
      };
    }

    // Execute the binary
    const startTime = Date.now();
    const result = await this.executeBinary(buildResult.binaryPath!, options.args);
    const duration = Date.now() - startTime;

    return {
      success: result.exitCode === 0,
      output: result.stdout,
      errors: result.stderr,
      duration,
    };
  }

  private async executeBinary(path: string, args: string[]): Promise<ExecutionResult> {
    const goRuntime = NativeModules.GoRuntime;

    return await goRuntime.executeBinary({
      path,
      args,
    });
  }
}
```

#### 10.5.2 Test Runner

```typescript
class GoTestService {
  async runTests(projectPath: string, options: TestOptions): Promise<TestResult> {
    const startTime = Date.now();

    try {
      const args = this.prepareTestArgs(options);

      const result = await this.executeTests(projectPath, args);

      const duration = Date.now() - startTime;
      const tests = this.parseTestOutput(result.stdout);

      return {
        success: result.exitCode === 0,
        output: result.stdout,
        errors: result.stderr,
        duration,
        tests,
        summary: this.calculateSummary(tests),
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        errors: error.message,
        duration: Date.now() - startTime,
        tests: [],
        summary: { total: 0, passed: 0, failed: 0, skipped: 0 },
      };
    }
  }

  private prepareTestArgs(options: TestOptions): string[] {
    const args = ['test'];

    if (options.verbose) {
      args.push('-v');
    }

    if (options.coverage) {
      args.push('-cover');
    }

    if (options.run) {
      args.push('-run', options.run);
    }

    if (options.timeout) {
      args.push('-timeout', options.timeout);
    }

    args.push('./...');

    return args;
  }

  private async executeTests(projectPath: string, args: string[]): Promise<ExecutionResult> {
    const goRuntime = NativeModules.GoRuntime;

    return await goRuntime.executeCommand({
      command: 'go',
      args,
      cwd: projectPath,
    });
  }

  private parseTestOutput(output: string): TestInfo[] {
    const tests: TestInfo[] = [];
    const lines = output.split('\n');

    for (const line of lines) {
      const match = line.match(/^=== RUN\s+(.+)$/);
      if (match) {
        tests.push({
          name: match[1],
          status: 'running',
          duration: 0,
        });
      }

      const passMatch = line.match(/^--- PASS:\s+(.+)\s+\(([\d.]+)s\)$/);
      if (passMatch) {
        const test = tests.find(t => t.name === passMatch[1]);
        if (test) {
          test.status = 'passed';
          test.duration = parseFloat(passMatch[2]);
        }
      }

      const failMatch = line.match(/^--- FAIL:\s+(.+)\s+\(([\d.]+)s\)$/);
      if (failMatch) {
        const test = tests.find(t => t.name === failMatch[1]);
        if (test) {
          test.status = 'failed';
          test.duration = parseFloat(failMatch[2]);
        }
      }
    }

    return tests;
  }

  private calculateSummary(tests: TestInfo[]): TestSummary {
    return {
      total: tests.length,
      passed: tests.filter(t => t.status === 'passed').length,
      failed: tests.filter(t => t.status === 'failed').length,
      skipped: tests.filter(t => t.status === 'skipped').length,
    };
  }
}
```

### 10.6 Project Management

#### 10.6.1 Project Structure

```typescript
interface GoProject {
  id: string;
  name: string;
  path: string;
  goModule: GoModule;
  files: ProjectFile[];
  settings: ProjectSettings;
  createdAt: Date;
  lastModified: Date;
}

interface GoModule {
  name: string;
  version: string;
  dependencies: Dependency[];
}

interface Dependency {
  name: string;
  version: string;
  path: string;
}

interface ProjectFile {
  path: string;
  name: string;
  type: FileType;
  size: number;
  modifiedAt: Date;
}

interface ProjectSettings {
  goVersion: string;
  buildTags: string[];
  env: Record<string, string>;
}

enum FileType {
  Go = 'go',
  Test = 'test',
  Mod = 'mod',
  Sum = 'sum',
  Other = 'other',
}
```

#### 10.6.2 Project Service

```typescript
class ProjectService {
  private projects: Map<string, GoProject> = new Map();

  async createProject(name: string, path: string): Promise<GoProject> {
    // Create project directory
    await fileService.createDirectory(path);

    // Initialize Go module
    await this.initializeGoModule(path, name);

    // Create project structure
    await this.createProjectStructure(path);

    const project: GoProject = {
      id: this.generateId(),
      name,
      path,
      goModule: {
        name: name,
        version: '1.0.0',
        dependencies: [],
      },
      files: await this.scanProjectFiles(path),
      settings: {
        goVersion: '1.21',
        buildTags: [],
        env: {},
      },
      createdAt: new Date(),
      lastModified: new Date(),
    };

    this.projects.set(project.id, project);
    return project;
  }

  private async initializeGoModule(path: string, name: string): Promise<void> {
    const goRuntime = NativeModules.GoRuntime;

    await goRuntime.executeCommand({
      command: 'go',
      args: ['mod', 'init', name],
      cwd: path,
    });
  }

  private async createProjectStructure(path: string): Promise<void> {
    // Create common directories
    await fileService.createDirectory(`${path}/cmd`);
    await fileService.createDirectory(`${path}/pkg`);
    await fileService.createDirectory(`${path}/internal`);
    await fileService.createDirectory(`${path}/api`);
    await fileService.createDirectory(`${path}/web`);
    await fileService.createDirectory(`${path}/scripts`);

    // Create main.go
    const mainGo = `package main

import "fmt"

func main() {
    fmt.Println("Hello, World!")
}
`;
    await fileService.writeFile(`${path}/main.go`, mainGo);

    // Create README.md
    const readme = `# ${path.split('/').pop()}

## Description

Your Go project description here.

## Usage

\`\`\`bash
go run main.go
\`\`\`
`;
    await fileService.writeFile(`${path}/README.md`, readme);

    // Create .gitignore
    const gitignore = `# Binaries for programs and plugins
*.exe
*.exe~
*.dll
*.so
*.dylib

# Test binary, built with \`go test -c\`
*.test

# Output of the go coverage tool
*.out

# Dependency directories
vendor/

# Go workspace file
go.work

# IDE
.idea/
.vscode/
*.swp
*.swo
*~
`;
    await fileService.writeFile(`${path}/.gitignore`, gitignore);
  }

  private async scanProjectFiles(path: string): Promise<ProjectFile[]> {
    const files: ProjectFile[] = [];
    const entries = await fileService.listFiles(path);

    for (const entry of entries) {
      if (entry.isDirectory) {
        const subFiles = await this.scanProjectFiles(entry.path);
        files.push(...subFiles);
      } else {
        const file: ProjectFile = {
          path: entry.path,
          name: entry.name,
          type: this.detectFileType(entry.name),
          size: entry.size || 0,
          modifiedAt: entry.modifiedAt || new Date(),
        };
        files.push(file);
      }
    }

    return files;
  }

  private detectFileType(name: string): FileType {
    if (name.endsWith('.go')) {
      if (name.endsWith('_test.go')) {
        return FileType.Test;
      }
      return FileType.Go;
    }
    if (name === 'go.mod') {
      return FileType.Mod;
    }
    if (name === 'go.sum') {
      return FileType.Sum;
    }
    return FileType.Other;
  }

  async openProject(path: string): Promise<GoProject> {
    const project = await this.loadProject(path);
    this.projects.set(project.id, project);
    return project;
  }

  private async loadProject(path: string): Promise<GoProject> {
    const name = path.split('/').pop() || 'Untitled';
    const goModule = await this.loadGoModule(path);
    const files = await this.scanProjectFiles(path);

    return {
      id: this.generateId(),
      name,
      path,
      goModule,
      files,
      settings: {
        goVersion: '1.21',
        buildTags: [],
        env: {},
      },
      createdAt: new Date(),
      lastModified: new Date(),
    };
  }

  private async loadGoModule(path: string): Promise<GoModule> {
    const modPath = `${path}/go.mod`;
    const content = await fileService.readFile(modPath);

    // Parse go.mod
    const nameMatch = content.match(/^module\s+(.+)$/m);
    const name = nameMatch ? nameMatch[1] : 'unknown';

    const dependencies: Dependency[] = [];
    const requireMatches = content.matchAll(/^require\s+(.+)\s+(.+)$/gm);
    for (const match of requireMatches) {
      dependencies.push({
        name: match[1],
        version: match[2],
        path: match[1],
      });
    }

    return {
      name,
      version: '1.0.0',
      dependencies,
    };
  }

  async addDependency(projectId: string, dependency: string): Promise<void> {
    const project = this.projects.get(projectId);
    if (!project) {
      throw new Error('Project not found');
    }

    const goRuntime = NativeModules.GoRuntime;

    await goRuntime.executeCommand({
      command: 'go',
      args: ['get', dependency],
      cwd: project.path,
    });

    // Reload project
    const updatedProject = await this.loadProject(project.path);
    this.projects.set(projectId, updatedProject);
  }

  async removeDependency(projectId: string, dependency: string): Promise<void> {
    const project = this.projects.get(projectId);
    if (!project) {
      throw new Error('Project not found');
    }

    const goRuntime = NativeModules.GoRuntime;

    await goRuntime.executeCommand({
      command: 'go',
      args: ['mod', 'tidy'],
      cwd: project.path,
    });

    // Reload project
    const updatedProject = await this.loadProject(project.path);
    this.projects.set(projectId, updatedProject);
  }

  private generateId(): string {
    return `project-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}
```

### 10.7 Code Navigation

#### 10.7.1 Go to Definition

```typescript
class GoToDefinitionProvider {
  constructor(private client: GoplsClient) {}

  async provideDefinition(
    model: monaco.editor.ITextModel,
    position: monaco.Position
  ): Promise<monaco.languages.Definition | null> {
    const params: DefinitionParams = {
      textDocument: {
        uri: model.uri.toString(),
      },
      position: {
        line: position.lineNumber - 1,
        character: position.column - 1,
      },
    };

    const locations = await this.client.getDefinition(params);

    if (!locations || locations.length === 0) {
      return null;
    }

    return locations.map(loc => ({
      uri: monaco.Uri.parse(loc.uri),
      range: this.convertRange(loc.range),
    }));
  }

  private convertRange(range: Range): monaco.IRange {
    return {
      startLineNumber: range.start.line + 1,
      startColumn: range.start.character + 1,
      endLineNumber: range.end.line + 1,
      endColumn: range.end.character + 1,
    };
  }
}
```

#### 10.7.2 Find References

```typescript
class FindReferencesProvider {
  constructor(private client: GoplsClient) {}

  async provideReferences(
    model: monaco.editor.ITextModel,
    position: monaco.Position,
    context: monaco.languages.ReferenceContext
  ): Promise<monaco.languages.Location[]> {
    const params: ReferenceParams = {
      textDocument: {
        uri: model.uri.toString(),
      },
      position: {
        line: position.lineNumber - 1,
        character: position.column - 1,
      },
      context: {
        includeDeclaration: context.includeDeclaration,
      },
    };

    const locations = await this.client.getReferences(params);

    return locations.map(loc => ({
      uri: monaco.Uri.parse(loc.uri),
      range: this.convertRange(loc.range),
    }));
  }

  private convertRange(range: Range): monaco.IRange {
    return {
      startLineNumber: range.start.line + 1,
      startColumn: range.start.character + 1,
      endLineNumber: range.end.line + 1,
      endColumn: range.end.character + 1,
    };
  }
}
```

### 10.8 Code Formatting

#### 10.8.1 Go Formatter

```typescript
class GoFormatter {
  async formatDocument(model: monaco.editor.ITextModel): Promise<monaco.languages.TextEdit[]> {
    const params: DocumentFormattingParams = {
      textDocument: {
        uri: model.uri.toString(),
      },
      options: {
        tabSize: 4,
        insertSpaces: true,
      },
    };

    const edits = await this.client.formatDocument(params);

    return edits.map(edit => ({
      range: this.convertRange(edit.range),
      text: edit.newText,
    }));
  }

  async formatRange(
    model: monaco.editor.ITextModel,
    range: monaco.IRange
  ): Promise<monaco.languages.TextEdit[]> {
    const params: DocumentRangeFormattingParams = {
      textDocument: {
        uri: model.uri.toString(),
      },
      range: this.convertRangeToLSP(range),
      options: {
        tabSize: 4,
        insertSpaces: true,
      },
    };

    const edits = await this.client.formatRange(params);

    return edits.map(edit => ({
      range: this.convertRange(edit.range),
      text: edit.newText,
    }));
  }

  private convertRange(range: Range): monaco.IRange {
    return {
      startLineNumber: range.start.line + 1,
      startColumn: range.start.character + 1,
      endLineNumber: range.end.line + 1,
      endColumn: range.end.character + 1,
    };
  }

  private convertRangeToLSP(range: monaco.IRange): Range {
    return {
      start: {
        line: range.startLineNumber - 1,
        character: range.startColumn - 1,
      },
      end: {
        line: range.endLineNumber - 1,
        character: range.endColumn - 1,
      },
    };
  }
}
```

### 10.9 Go IDE Summary

| Component | Technology | Purpose |
|-----------|------------|---------|
| Editor | Monaco Editor | Code editing |
| Syntax Highlighting | Monaco Tokenizer | Go syntax highlighting |
| LSP Client | Custom TypeScript | gopls integration |
| Completion | gopls | Code completion |
| Diagnostics | gopls | Error detection |
| Build Service | Go Mobile | Go compilation |
| Test Service | Go Mobile | Test execution |
| Project Service | Custom TypeScript | Project management |

**Key Features**:
- Full Go language support via gopls
- Code completion and diagnostics
- Go to definition and find references
- Build and test integration
- Project management
- Code formatting

**Performance Optimizations**:
- Incremental compilation
- Cached diagnostics
- Lazy loading
- Background processing

**Integration Points**:
- Go Mobile for runtime
- gopls for language features
- Monaco Editor for editing
- React Native for UI

---

## 11. Smart File Actions/Workflow Engine

### 11.1 Workflow Engine Architecture

The Smart File Actions/Workflow Engine provides intelligent file management and automation capabilities, allowing users to create custom workflows for file operations.

### 11.2 Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    Workflow UI Layer                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  Workflow   │  │  Action      │  │  Template    │      │
│  │  Builder    │  │  Editor      │  │  Browser     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                  Workflow Engine Layer                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  Workflow   │  │  Action      │  │  Trigger     │      │
│  │  Manager    │  │  Registry    │  │  Manager     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                   Action Execution Layer                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  File       │  │  Go          │  │  System      │      │
│  │  Actions    │  │  Actions     │  │  Actions     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                    iOS System APIs                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  Files      │  │  Shortcuts   │  │  App Intents │      │
│  │  App        │  │              │  │              │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

### 11.3 Workflow Definition

#### 11.3.1 Workflow Structure

```typescript
interface Workflow {
  id: string;
  name: string;
  description: string;
  actions: WorkflowAction[];
  triggers: WorkflowTrigger[];
  conditions: WorkflowCondition[];
  settings: WorkflowSettings;
  createdAt: Date;
  updatedAt: Date;
}

interface WorkflowAction {
  id: string;
  type: ActionType;
  config: ActionConfig;
  enabled: boolean;
}

interface WorkflowTrigger {
  type: TriggerType;
  config: TriggerConfig;
}

interface WorkflowCondition {
  type: ConditionType;
  config: ConditionConfig;
}

interface WorkflowSettings {
  runInBackground: boolean;
  notifyOnCompletion: boolean;
  retryOnFailure: boolean;
  maxRetries: number;
}

enum ActionType {
  FileOperation = 'file_operation',
  GoBuild = 'go_build',
  GoRun = 'go_run',
  GoTest = 'go_test',
  CustomScript = 'custom_script',
  Notification = 'notification',
  CopyToClipboard = 'copy_to_clipboard',
  Share = 'share',
}

enum TriggerType {
  Manual = 'manual',
  FileChange = 'file_change',
  Schedule = 'schedule',
  AppLaunch = 'app_launch',
  Shortcut = 'shortcut',
}

enum ConditionType {
  FileType = 'file_type',
  FileSize = 'file_size',
  Time = 'time',
  Location = 'location',
  Custom = 'custom',
}
```

### 11.4 Action Registry

#### 11.4.1 Action Definition

```typescript
interface ActionDefinition {
  type: ActionType;
  name: string;
  description: string;
  icon: string;
  category: ActionCategory;
  configSchema: JSONSchema;
  execute: (config: ActionConfig, context: ExecutionContext) => Promise<ActionResult>;
}

enum ActionCategory {
  File = 'file',
  Go = 'go',
  System = 'system',
  Utility = 'utility',
}
```

#### 11.4.2 Action Registry Implementation

```typescript
class ActionRegistry {
  private actions: Map<ActionType, ActionDefinition> = new Map();

  register(definition: ActionDefinition): void {
    this.actions.set(definition.type, definition);
  }

  get(type: ActionType): ActionDefinition | undefined {
    return this.actions.get(type);
  }

  getAll(): ActionDefinition[] {
    return Array.from(this.actions.values());
  }

  getByCategory(category: ActionCategory): ActionDefinition[] {
    return Array.from(this.actions.values()).filter(
      action => action.category === category
    );
  }

  search(query: string): ActionDefinition[] {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.actions.values()).filter(
      action =>
        action.name.toLowerCase().includes(lowerQuery) ||
        action.description.toLowerCase().includes(lowerQuery)
    );
  }
}
```

### 11.5 Built-in Actions

#### 11.5.1 File Actions

```typescript
// Copy file action
const copyFileAction: ActionDefinition = {
  type: ActionType.FileOperation,
  name: 'Copy File',
  description: 'Copy a file to a new location',
  icon: 'copy',
  category: ActionCategory.File,
  configSchema: {
    type: 'object',
    properties: {
      source: {
        type: 'string',
        title: 'Source File',
        description: 'Path to the source file',
      },
      destination: {
        type: 'string',
        title: 'Destination',
        description: 'Path to the destination',
      },
      overwrite: {
        type: 'boolean',
        title: 'Overwrite',
        description: 'Overwrite existing file',
        default: false,
      },
    },
    required: ['source', 'destination'],
  },
  execute: async (config, context) => {
    const { source, destination, overwrite } = config;

    try {
      await fileService.copy(source, destination, overwrite);
      return {
        success: true,
        message: `File copied to ${destination}`,
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to copy file: ${error.message}`,
      };
    }
  },
};

// Move file action
const moveFileAction: ActionDefinition = {
  type: ActionType.FileOperation,
  name: 'Move File',
  description: 'Move a file to a new location',
  icon: 'move',
  category: ActionCategory.File,
  configSchema: {
    type: 'object',
    properties: {
      source: {
        type: 'string',
        title: 'Source File',
        description: 'Path to the source file',
      },
      destination: {
        type: 'string',
        title: 'Destination',
        description: 'Path to the destination',
      },
      overwrite: {
        type: 'boolean',
        title: 'Overwrite',
        description: 'Overwrite existing file',
        default: false,
      },
    },
    required: ['source', 'destination'],
  },
  execute: async (config, context) => {
    const { source, destination, overwrite } = config;

    try {
      await fileService.move(source, destination, overwrite);
      return {
        success: true,
        message: `File moved to ${destination}`,
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to move file: ${error.message}`,
      };
    }
  },
};

// Delete file action
const deleteFileAction: ActionDefinition = {
  type: ActionType.FileOperation,
  name: 'Delete File',
  description: 'Delete a file or directory',
  icon: 'delete',
  category: ActionCategory.File,
  configSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        title: 'Path',
        description: 'Path to the file or directory',
      },
      recursive: {
        type: 'boolean',
        title: 'Recursive',
        description: 'Delete directory recursively',
        default: false,
      },
    },
    required: ['path'],
  },
  execute: async (config, context) => {
    const { path, recursive } = config;

    try {
      await fileService.remove(path, recursive);
      return {
        success: true,
        message: `File deleted: ${path}`,
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to delete file: ${error.message}`,
      };
    }
  },
};

// Create directory action
const createDirectoryAction: ActionDefinition = {
  type: ActionType.FileOperation,
  name: 'Create Directory',
  description: 'Create a new directory',
  icon: 'folder',
  category: ActionCategory.File,
  configSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        title: 'Path',
        description: 'Path to the new directory',
      },
      recursive: {
        type: 'boolean',
        title: 'Recursive',
        description: 'Create parent directories',
        default: true,
      },
    },
    required: ['path'],
  },
  execute: async (config, context) => {
    const { path, recursive } = config;

    try {
      await fileService.createDirectory(path, recursive);
      return {
        success: true,
        message: `Directory created: ${path}`,
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to create directory: ${error.message}`,
      };
    }
  },
};
```

#### 11.5.2 Go Actions

```typescript
// Go build action
const goBuildAction: ActionDefinition = {
  type: ActionType.GoBuild,
  name: 'Go Build',
  description: 'Build a Go project',
  icon: 'build',
  category: ActionCategory.Go,
  configSchema: {
    type: 'object',
    properties: {
      projectPath: {
        type: 'string',
        title: 'Project Path',
        description: 'Path to the Go project',
      },
      output: {
        type: 'string',
        title: 'Output',
        description: 'Output binary path',
      },
      tags: {
        type: 'string',
        title: 'Build Tags',
        description: 'Build tags',
      },
      race: {
        type: 'boolean',
        title: 'Race Detector',
        description: 'Enable race detector',
        default: false,
      },
    },
    required: ['projectPath'],
  },
  execute: async (config, context) => {
    const { projectPath, output, tags, race } = config;

    try {
      const result = await goBuildService.build(projectPath, {
        output,
        tags,
        race,
      });

      return {
        success: result.success,
        message: result.success ? 'Build successful' : 'Build failed',
        data: result,
      };
    } catch (error) {
      return {
        success: false,
        message: `Build failed: ${error.message}`,
      };
    }
  },
};

// Go run action
const goRunAction: ActionDefinition = {
  type: ActionType.GoRun,
  name: 'Go Run',
  description: 'Run a Go program',
  icon: 'play',
  category: ActionCategory.Go,
  configSchema: {
    type: 'object',
    properties: {
      projectPath: {
        type: 'string',
        title: 'Project Path',
        description: 'Path to the Go project',
      },
      args: {
        type: 'array',
        title: 'Arguments',
        description: 'Command line arguments',
        items: {
          type: 'string',
        },
      },
    },
    required: ['projectPath'],
  },
  execute: async (config, context) => {
    const { projectPath, args } = config;

    try {
      const result = await goBuildService.run(projectPath, {
        args: args || [],
      });

      return {
        success: result.success,
        message: result.success ? 'Run successful' : 'Run failed',
        data: result,
      };
    } catch (error) {
      return {
        success: false,
        message: `Run failed: ${error.message}`,
      };
    }
  },
};

// Go test action
const goTestAction: ActionDefinition = {
  type: ActionType.GoTest,
  name: 'Go Test',
  description: 'Run Go tests',
  icon: 'test',
  category: ActionCategory.Go,
  configSchema: {
    type: 'object',
    properties: {
      projectPath: {
        type: 'string',
        title: 'Project Path',
        description: 'Path to the Go project',
      },
      verbose: {
        type: 'boolean',
        title: 'Verbose',
        description: 'Verbose output',
        default: false,
      },
      coverage: {
        type: 'boolean',
        title: 'Coverage',
        description: 'Enable coverage',
        default: false,
      },
      run: {
        type: 'string',
        title: 'Run',
        description: 'Run tests matching pattern',
      },
    },
    required: ['projectPath'],
  },
  execute: async (config, context) => {
    const { projectPath, verbose, coverage, run } = config;

    try {
      const result = await goTestService.runTests(projectPath, {
        verbose,
        coverage,
        run,
      });

      return {
        success: result.success,
        message: result.success ? 'Tests passed' : 'Tests failed',
        data: result,
      };
    } catch (error) {
      return {
        success: false,
        message: `Tests failed: ${error.message}`,
      };
    }
  },
};
```

#### 11.5.3 System Actions

```typescript
// Notification action
const notificationAction: ActionDefinition = {
  type: ActionType.Notification,
  name: 'Send Notification',
  description: 'Send a local notification',
  icon: 'notification',
  category: ActionCategory.System,
  configSchema: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        title: 'Title',
        description: 'Notification title',
      },
      body: {
        type: 'string',
        title: 'Body',
        description: 'Notification body',
      },
      sound: {
        type: 'boolean',
        title: 'Sound',
        description: 'Play sound',
        default: true,
      },
    },
    required: ['title', 'body'],
  },
  execute: async (config, context) => {
    const { title, body, sound } = config;

    try {
      await notificationService.send({
        title,
        body,
        sound,
      });

      return {
        success: true,
        message: 'Notification sent',
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to send notification: ${error.message}`,
      };
    }
  },
};

// Copy to clipboard action
const copyToClipboardAction: ActionDefinition = {
  type: ActionType.CopyToClipboard,
  name: 'Copy to Clipboard',
  description: 'Copy text to clipboard',
  icon: 'clipboard',
  category: ActionCategory.Utility,
  configSchema: {
    type: 'object',
    properties: {
      text: {
        type: 'string',
        title: 'Text',
        description: 'Text to copy',
      },
    },
    required: ['text'],
  },
  execute: async (config, context) => {
    const { text } = config;

    try {
      await clipboardService.setString(text);

      return {
        success: true,
        message: 'Text copied to clipboard',
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to copy to clipboard: ${error.message}`,
      };
    }
  },
};

// Share action
const shareAction: ActionDefinition = {
  type: ActionType.Share,
  name: 'Share',
  description: 'Share content',
  icon: 'share',
  category: ActionCategory.Utility,
  configSchema: {
    type: 'object',
    properties: {
      text: {
        type: 'string',
        title: 'Text',
        description: 'Text to share',
      },
      url: {
        type: 'string',
        title: 'URL',
        description: 'URL to share',
      },
      file: {
        type: 'string',
        title: 'File',
        description: 'File path to share',
      },
    },
  },
  execute: async (config, context) => {
    const { text, url, file } = config;

    try {
      await shareService.share({
        text,
        url,
        file,
      });

      return {
        success: true,
        message: 'Content shared',
      };
    } catch (error) {
      return {
        success: false,
        message: `Failed to share: ${error.message}`,
      };
    }
  },
};
```

### 11.6 Workflow Execution

#### 11.6.1 Workflow Executor

```typescript
class WorkflowExecutor {
  constructor(
    private actionRegistry: ActionRegistry,
    private triggerManager: TriggerManager
  ) {}

  async execute(workflow: Workflow, context: ExecutionContext): Promise<WorkflowResult> {
    const startTime = Date.now();
    const results: ActionResult[] = [];

    // Check conditions
    const conditionsMet = await this.checkConditions(workflow.conditions, context);
    if (!conditionsMet) {
      return {
        success: false,
        message: 'Conditions not met',
        duration: Date.now() - startTime,
        results: [],
      };
    }

    // Execute actions
    for (const action of workflow.actions) {
      if (!action.enabled) {
        continue;
      }

      const actionDefinition = this.actionRegistry.get(action.type);
      if (!actionDefinition) {
        results.push({
          success: false,
          message: `Action not found: ${action.type}`,
        });
        continue;
      }

      try {
        const result = await actionDefinition.execute(action.config, context);
        results.push(result);

        if (!result.success && !workflow.settings.retryOnFailure) {
          break;
        }
      } catch (error) {
        results.push({
          success: false,
          message: `Action failed: ${error.message}`,
        });

        if (!workflow.settings.retryOnFailure) {
          break;
        }
      }
    }

    const duration = Date.now() - startTime;
    const success = results.every(result => result.success);

    // Send notification if enabled
    if (workflow.settings.notifyOnCompletion) {
      await this.sendCompletionNotification(workflow, success, duration);
    }

    return {
      success,
      message: success ? 'Workflow completed successfully' : 'Workflow failed',
      duration,
      results,
    };
  }

  private async checkConditions(
    conditions: WorkflowCondition[],
    context: ExecutionContext
  ): Promise<boolean> {
    for (const condition of conditions) {
      const met = await this.evaluateCondition(condition, context);
      if (!met) {
        return false;
      }
    }
    return true;
  }

  private async evaluateCondition(
    condition: WorkflowCondition,
    context: ExecutionContext
  ): Promise<boolean> {
    // Implement condition evaluation logic
    return true;
  }

  private async sendCompletionNotification(
    workflow: Workflow,
    success: boolean,
    duration: number
  ): Promise<void> {
    const title = success ? 'Workflow Completed' : 'Workflow Failed';
    const body = `${workflow.name} completed in ${duration}ms`;

    await notificationService.send({
      title,
      body,
      sound: true,
    });
  }
}
```

#### 11.6.2 Execution Context

```typescript
interface ExecutionContext {
  workflowId: string;
  trigger: TriggerType;
  variables: Record<string, any>;
  files: FileContext[];
  timestamp: Date;
}

interface FileContext {
  path: string;
  type: string;
  size: number;
  modifiedAt: Date;
}

class ExecutionContextBuilder {
  private context: ExecutionContext = {
    workflowId: '',
    trigger: TriggerType.Manual,
    variables: {},
    files: [],
    timestamp: new Date(),
  };

  withWorkflowId(id: string): this {
    this.context.workflowId = id;
    return this;
  }

  withTrigger(trigger: TriggerType): this {
    this.context.trigger = trigger;
    return this;
  }

  withVariable(key: string, value: any): this {
    this.context.variables[key] = value;
    return this;
  }

  withFile(file: FileContext): this {
    this.context.files.push(file);
    return this;
  }

  build(): ExecutionContext {
    return { ...this.context };
  }
}
```

### 11.7 Trigger Management

#### 11.7.1 Trigger Manager

```typescript
class TriggerManager {
  private triggers: Map<string, WorkflowTrigger[]> = new Map();

  register(workflowId: string, trigger: WorkflowTrigger): void {
    if (!this.triggers.has(workflowId)) {
      this.triggers.set(workflowId, []);
    }
    this.triggers.get(workflowId)!.push(trigger);
  }

  unregister(workflowId: string, trigger: WorkflowTrigger): void {
    const triggers = this.triggers.get(workflowId);
    if (triggers) {
      const index = triggers.indexOf(trigger);
      if (index !== -1) {
        triggers.splice(index, 1);
      }
    }
  }

  async handleTrigger(trigger: TriggerType, data: any): Promise<void> {
    for (const [workflowId, triggers] of this.triggers) {
      for (const workflowTrigger of triggers) {
        if (workflowTrigger.type === trigger) {
          await this.executeWorkflow(workflowId, trigger, data);
        }
      }
    }
  }

  private async executeWorkflow(
    workflowId: string,
    trigger: TriggerType,
    data: any
  ): Promise<void> {
    const context = new ExecutionContextBuilder()
      .withWorkflowId(workflowId)
      .withTrigger(trigger)
      .withVariable('triggerData', data)
      .build();

    // Execute workflow
    // ...
  }
}
```

#### 11.7.2 File Change Trigger

```typescript
class FileChangeTrigger {
  private watchers: Map<string, FileSystemWatcher> = new Map();

  watch(path: string, callback: (event: FileChangeEvent) => void): void {
    const watcher = new FileSystemWatcher(path);
    watcher.on('change', callback);
    this.watchers.set(path, watcher);
  }

  unwatch(path: string): void {
    const watcher = this.watchers.get(path);
    if (watcher) {
      watcher.dispose();
      this.watchers.delete(path);
    }
  }

  dispose(): void {
    for (const watcher of this.watchers.values()) {
      watcher.dispose();
    }
    this.watchers.clear();
  }
}
```

### 11.8 Workflow Templates

#### 11.8.1 Template Definition

```typescript
interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  icon: string;
  actions: WorkflowAction[];
  triggers: WorkflowTrigger[];
  variables: TemplateVariable[];
}

interface TemplateVariable {
  name: string;
  type: VariableType;
  description: string;
  defaultValue?: any;
  required: boolean;
}

enum TemplateCategory {
  Development = 'development',
  FileManagement = 'file_management',
  Automation = 'automation',
  Productivity = 'productivity',
}

enum VariableType {
  String = 'string',
  Number = 'number',
  Boolean = 'boolean',
  Array = 'array',
  Object = 'object',
  File = 'file',
  Directory = 'directory',
}
```

#### 11.8.2 Built-in Templates

```typescript
// Build and test template
const buildAndTestTemplate: WorkflowTemplate = {
  id: 'build-and-test',
  name: 'Build and Test',
  description: 'Build project and run tests',
  category: TemplateCategory.Development,
  icon: 'build',
  actions: [
    {
      id: 'build',
      type: ActionType.GoBuild,
      config: {
        projectPath: '{{projectPath}}',
        output: '/tmp/app',
      },
      enabled: true,
    },
    {
      id: 'test',
      type: ActionType.GoTest,
      config: {
        projectPath: '{{projectPath}}',
        verbose: true,
        coverage: true,
      },
      enabled: true,
    },
  ],
  triggers: [
    {
      type: TriggerType.Manual,
      config: {},
    },
  ],
  variables: [
    {
      name: 'projectPath',
      type: VariableType.Directory,
      description: 'Path to the Go project',
      required: true,
    },
  ],
};

// Clean build artifacts template
const cleanBuildTemplate: WorkflowTemplate = {
  id: 'clean-build',
  name: 'Clean Build Artifacts',
  description: 'Remove build artifacts and temporary files',
  category: TemplateCategory.FileManagement,
  icon: 'clean',
  actions: [
    {
      id: 'remove-bin',
      type: ActionType.FileOperation,
      config: {
        path: '{{projectPath}}/bin',
        recursive: true,
      },
      enabled: true,
    },
    {
      id: 'remove-tmp',
      type: ActionType.FileOperation,
      config: {
        path: '{{projectPath}}/tmp',
        recursive: true,
      },
      enabled: true,
    },
  ],
  triggers: [
    {
      type: TriggerType.Manual,
      config: {},
    },
  ],
  variables: [
    {
      name: 'projectPath',
      type: VariableType.Directory,
      description: 'Path to the project',
      required: true,
    },
  ],
};

// Deploy template
const deployTemplate: WorkflowTemplate = {
  id: 'deploy',
  name: 'Deploy',
  description: 'Build and deploy application',
  category: TemplateCategory.Automation,
  icon: 'deploy',
  actions: [
    {
      id: 'build',
      type: ActionType.GoBuild,
      config: {
        projectPath: '{{projectPath}}',
        output: '{{outputPath}}',
      },
      enabled: true,
    },
    {
      id: 'notify',
      type: ActionType.Notification,
      config: {
        title: 'Deployment Complete',
        body: 'Application deployed successfully',
      },
      enabled: true,
    },
  ],
  triggers: [
    {
      type: TriggerType.Manual,
      config: {},
    },
  ],
  variables: [
    {
      name: 'projectPath',
      type: VariableType.Directory,
      description: 'Path to the project',
      required: true,
    },
    {
      name: 'outputPath',
      type: VariableType.String,
      description: 'Output binary path',
      required: true,
    },
  ],
};
```

### 11.9 Smart Actions

#### 11.9.1 Action Suggestion Engine

```typescript
class ActionSuggestionEngine {
  private actionRegistry: ActionRegistry;
  private usageHistory: UsageHistory;

  constructor(actionRegistry: ActionRegistry) {
    this.actionRegistry = actionRegistry;
    this.usageHistory = new UsageHistory();
  }

  async suggestActions(context: SuggestionContext): Promise<ActionSuggestion[]> {
    const suggestions: ActionSuggestion[] = [];

    // Get file-based suggestions
    const fileSuggestions = await this.suggestFileActions(context);
    suggestions.push(...fileSuggestions);

    // Get Go-based suggestions
    const goSuggestions = await this.suggestGoActions(context);
    suggestions.push(...goSuggestions);

    // Get usage-based suggestions
    const usageSuggestions = this.suggestUsageBasedActions(context);
    suggestions.push(...usageSuggestions);

    // Sort and limit
    return this.rankAndLimit(suggestions, 10);
  }

  private async suggestFileActions(context: SuggestionContext): Promise<ActionSuggestion[]> {
    const suggestions: ActionSuggestion[] = [];

    if (context.files) {
      for (const file of context.files) {
        // Suggest build action for Go files
        if (file.type === 'go') {
          suggestions.push({
            action: this.actionRegistry.get(ActionType.GoBuild)!,
            confidence: 0.8,
            reason: 'Go file detected',
          });
        }

        // Suggest test action for test files
        if (file.name.endsWith('_test.go')) {
          suggestions.push({
            action: this.actionRegistry.get(ActionType.GoTest)!,
            confidence: 0.9,
            reason: 'Test file detected',
          });
        }
      }
    }

    return suggestions;
  }

  private async suggestGoActions(context: SuggestionContext): Promise<ActionSuggestion[]> {
    const suggestions: ActionSuggestion[] = [];

    // Check if there's a go.mod file
    if (context.files?.some(f => f.name === 'go.mod')) {
      suggestions.push({
        action: this.actionRegistry.get(ActionType.GoBuild)!,
        confidence: 0.7,
        reason: 'Go module detected',
      });

      suggestions.push({
        action: this.actionRegistry.get(ActionType.GoTest)!,
        confidence: 0.6,
        reason: 'Go module detected',
      });
    }

    return suggestions;
  }

  private suggestUsageBasedActions(context: SuggestionContext): ActionSuggestion[] {
    const suggestions: ActionSuggestion[] = [];

    // Get frequently used actions
    const frequentActions = this.usageHistory.getFrequentActions(5);

    for (const action of frequentActions) {
      suggestions.push({
        action,
        confidence: 0.5,
        reason: 'Frequently used',
      });
    }

    return suggestions;
  }

  private rankAndLimit(suggestions: ActionSuggestion[], limit: number): ActionSuggestion[] {
    // Sort by confidence
    suggestions.sort((a, b) => b.confidence - a.confidence);

    // Remove duplicates
    const unique = new Map<string, ActionSuggestion>();
    for (const suggestion of suggestions) {
      const key = suggestion.action.type;
      if (!unique.has(key) || unique.get(key)!.confidence < suggestion.confidence) {
        unique.set(key, suggestion);
      }
    }

    // Limit results
    return Array.from(unique.values()).slice(0, limit);
  }
}
```

#### 11.9.2 Usage History

```typescript
class UsageHistory {
  private history: Map<string, UsageEntry[]> = new Map();
  private maxEntries: number = 100;

  record(actionType: ActionType, context: ExecutionContext): void {
    const key = this.getContextKey(context);
    const entries = this.history.get(key) || [];

    entries.push({
      actionType,
      timestamp: new Date(),
      context,
    });

    // Enforce max entries
    if (entries.length > this.maxEntries) {
      entries.shift();
    }

    this.history.set(key, entries);
  }

  getFrequentActions(count: number): ActionDefinition[] {
    const frequencies = new Map<ActionType, number>();

    for (const entries of this.history.values()) {
      for (const entry of entries) {
        const current = frequencies.get(entry.actionType) || 0;
        frequencies.set(entry.actionType, current + 1);
      }
    }

    // Sort by frequency
    const sorted = Array.from(frequencies.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, count);

    // Return action definitions
    return sorted.map(([type]) => this.actionRegistry.get(type)!);
  }

  private getContextKey(context: ExecutionContext): string {
    return `${context.workflowId}-${context.trigger}`;
  }
}
```

### 11.10 Workflow UI Components

#### 11.10.1 Workflow Builder

```typescript
interface WorkflowBuilderProps {
  workflow: Workflow;
  onSave: (workflow: Workflow) => void;
  onCancel: () => void;
}

const WorkflowBuilder: React.FC<WorkflowBuilderProps> = ({
  workflow,
  onSave,
  onCancel,
}) => {
  const [name, setName] = useState(workflow.name);
  const [description, setDescription] = useState(workflow.description);
  const [actions, setActions] = useState<WorkflowAction[]>(workflow.actions);
  const [triggers, setTriggers] = useState<WorkflowTrigger[]>(workflow.triggers);

  const addAction = (actionType: ActionType) => {
    const newAction: WorkflowAction = {
      id: generateId(),
      type: actionType,
      config: {},
      enabled: true,
    };
    setActions([...actions, newAction]);
  };

  const removeAction = (actionId: string) => {
    setActions(actions.filter(a => a.id !== actionId));
  };

  const updateAction = (actionId: string, updates: Partial<WorkflowAction>) => {
    setActions(
      actions.map(a =>
        a.id === actionId ? { ...a, ...updates } : a
      )
    );
  };

  const handleSave = () => {
    const updatedWorkflow: Workflow = {
      ...workflow,
      name,
      description,
      actions,
      triggers,
      updatedAt: new Date(),
    };
    onSave(updatedWorkflow);
  };

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.nameInput}
        value={name}
        onChangeText={setName}
        placeholder="Workflow name"
      />

      <TextInput
        style={styles.descriptionInput}
        value={description}
        onChangeText={setDescription}
        placeholder="Description"
        multiline
      />

      <ActionList
        actions={actions}
        onAdd={addAction}
        onRemove={removeAction}
        onUpdate={updateAction}
      />

      <TriggerList
        triggers={triggers}
        onAdd={addTrigger}
        onRemove={removeTrigger}
      />

      <View style={styles.buttonContainer}>
        <Button title="Cancel" onPress={onCancel} />
        <Button title="Save" onPress={handleSave} />
      </View>
    </View>
  );
};
```

#### 11.10.2 Action List

```typescript
interface ActionListProps {
  actions: WorkflowAction[];
  onAdd: (type: ActionType) => void;
  onRemove: (id: string) => void;
  onUpdate: (id: string, updates: Partial<WorkflowAction>) => void;
}

const ActionList: React.FC<ActionListProps> = ({
  actions,
  onAdd,
  onRemove,
  onUpdate,
}) => {
  const [showAddDialog, setShowAddDialog] = useState(false);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Actions</Text>

      {actions.map((action, index) => (
        <ActionItem
          key={action.id}
          action={action}
          index={index}
          onRemove={() => onRemove(action.id)}
          onUpdate={(updates) => onUpdate(action.id, updates)}
        />
      ))}

      <Button
        title="Add Action"
        onPress={() => setShowAddDialog(true)}
      />

      <ActionPicker
        visible={showAddDialog}
        onSelect={(type) => {
          onAdd(type);
          setShowAddDialog(false);
        }}
        onClose={() => setShowAddDialog(false)}
      />
    </View>
  );
};
```

### 11.11 Workflow Engine Summary

| Component | Technology | Purpose |
|-----------|------------|---------|
| Workflow Manager | Custom TypeScript | Workflow lifecycle |
| Action Registry | Custom TypeScript | Action management |
| Action Executor | Custom TypeScript | Action execution |
| Trigger Manager | Custom TypeScript | Trigger handling |
| Suggestion Engine | Custom TypeScript | Smart suggestions |
| Usage History | Custom TypeScript | Usage tracking |

**Key Features**:
- Visual workflow builder
- Extensible action system
- Smart action suggestions
- Trigger-based automation
- Workflow templates
- Usage tracking

**Integration Points**:
- File system for file actions
- Go runtime for Go actions
- iOS APIs for system actions
- Shortcuts for automation

---

*End of Sections 8-11. Continue to next document for sections 12-15.*