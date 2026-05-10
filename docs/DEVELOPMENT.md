# Development guide

Day-to-day reference for working on Codex from Linux. macOS-specific
workflow lives in [`IOS_BRING_UP.md`](./IOS_BRING_UP.md).

## One-time setup

```bash
# Node 16+ (we use 22 in dev)
node -v

# Install JS deps
npm install

# Go toolchain (1.22+) — only if you want to run cloud services
go version
```

## Daily checks

### TypeScript

```bash
npm run type-check        # tsc --noEmit, must be clean
npm run lint              # ESLint
npm run format            # prettier write
```

### Unit tests

```bash
npm test                  # all jest unit suites
npm run test:watch        # watch mode
npm run test:coverage     # with coverage
```

### Integration tests

These spin up real Go services and drive them from the TS clients.

```bash
npm run test:integration
```

Currently covers:
- `module-resolver` resolve + healthz + bad input
- `lsp-service` initialize + completion + push diagnostics

### Go services

```bash
( cd cloud-services/module-resolver && go test ./... )
( cd cloud-services/build-service   && go test ./... )
( cd cloud-services/lsp-service     && go test ./... )

# Run all three locally
( cd cloud-services/module-resolver && PORT=8080 go run . ) &
( cd cloud-services/build-service   && PORT=8081 go run . ) &
( cd cloud-services/lsp-service     && PORT=8082 go run . ) &
```

In the app's Settings → Cloud section, point each URL at
`http://localhost:8080…8082` (and `ws://` for LSP).

## Project layout cheat-sheet

| Folder | Owner | When you change it |
|---|---|---|
| `src/core/` | All | Action manifests, registry, workflow engine |
| `src/editor/` | Editor | Highlighting, parser, LSP hooks |
| `src/terminal/` | Terminal | TS terminal session abstractions |
| `src/workspace/` | Workspace | Files, persistence |
| `src/settings/` | Settings | App settings, theme/locale |
| `src/cloud/` | Cloud | HTTP/WS clients to backend services |
| `src/native/` | Bridge | TurboModule TS interfaces |
| `src/screens/` | UI | Each screen lives here |
| `src/components/` | UI | Reusable widgets |
| `swift-packages/` | iOS | Swift Core / TerminalKit / EditorKit |
| `ios-bridge/` | iOS | Native modules awaiting Xcode wiring |
| `cloud-services/` | Backend | Go services |

## Common tasks

### Add a new Action

1. Add `src/core/manifests/<id>.json` (must pass `parseManifest` schema).
2. Register the manifest by importing it in `src/core/manifests/index.ts`.
3. If the action runs natively, add a Swift handler in `ios-bridge/CodexActions/Handlers/`.
4. Until the iOS handler exists, add a stub handler in
   `src/core/handlers/stubHandlers.ts` so `bootstrap.test.ts` parity check passes.
5. Add a unit test that exercises the manifest's capability set.

### Add a new screen

1. `src/screens/<Name>Screen.tsx` — read theme/i18n via `useTheme()` and `useT()`.
2. Add to `RootStackParamList` in `src/App.tsx`.
3. Register it in the `Stack.Navigator`.
4. Add a smoke test in `src/__tests__/screens.smoke.test.tsx`.

### Add a new ADR

```bash
cp docs/adr/0001-hybrid-architecture.md docs/adr/0005-<topic>.md
# Edit, set status to Proposed, link from docs/adr/README.md
```

### Add a new cloud service

1. `cloud-services/<name>/` with its own `go.mod`.
2. Add to `cloud-services/go.work`.
3. Mirror request/response types in `cloud-services/shared/types.go` and
   in `src/cloud/types.ts` so the wire stays in sync.
4. Add a TS client in `src/cloud/<name>Client.ts` + unit tests.
5. Add an integration test in `src/cloud/__tests__/<name>.integration.test.ts`.

## Pre-PR checklist

- [ ] `npm run type-check` clean
- [ ] `npm test` green
- [ ] `npm run lint` clean
- [ ] All Go services pass `go test ./...` and `go vet ./...`
- [ ] If you added a manifest, `bootstrap.test.ts` parity check passes
- [ ] If you added a public type, schemas match the Swift / Go side
- [ ] If you changed a public API, ADR or PR description explains why
