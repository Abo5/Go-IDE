# Contributing to Codex

Thanks for considering a contribution. This document explains how to set
up your environment, the change-control rules we follow, and the bar for
landing a pull request.

## TL;DR before your first PR

- Read `MASTER_PLAN.md` once. It's the source of truth for scope.
- Read every ADR in `docs/adr/`. They're short and they explain
  *why* the architecture is what it is.
- Fork → branch → PR. Keep PRs small enough that a reviewer can read
  them top-to-bottom in <30 minutes.
- All checks must be green: `npm run type-check`, `npm run lint`,
  `npm test`, and the relevant `go test ./...`.

## Setting up your environment

```bash
# Node 20 recommended; 18 is the floor.
node -v

# Install JS deps
npm install

# Sanity:
npm run type-check
npm run lint
npm test

# Cloud services (optional unless you're touching them)
( cd cloud-services/module-resolver && go test ./... )
( cd cloud-services/build-service   && go test ./... )
( cd cloud-services/lsp-service     && go test ./... )

# Spin everything up locally:
npm run cloud:up
```

iOS work needs macOS — see [`docs/IOS_BRING_UP.md`](./docs/IOS_BRING_UP.md).

## Change-control rules

### 1. ADRs for architecture, PR descriptions for everything else

If your change affects the **shape** of the system — a new package
boundary, a new data flow, a new on-device runtime — write an ADR
under `docs/adr/000N-<topic>.md` first. PR reviewers can disagree with
the ADR; they shouldn't have to disagree with 800 lines of code.

If your change is a feature, bug fix, refactor inside an existing
boundary, etc., a clear PR description is enough.

### 2. Capability whitelist is sacred

No code path may execute work outside the documented capability set
(`src/core/types/capabilities.ts`). If you need a new capability,
add it to that list, document why, and update the App Review notes
template (`MASTER_PLAN.md` §5).

### 3. App Store guideline 2.5.2

We do not ship anything that downloads or executes code. Every Action
handler is compiled into the app. Every Go build runs in the cloud.
This is non-negotiable for v1.

### 4. Manifests stay JSON

Action manifests live in `src/core/manifests/*.json` and parse via
`parseManifest`. Don't add programmatic registration paths. Workflows
are the same — JSON in `src/core/workflows/`, validated at boot.

### 5. Bridge contracts stay typed

Anything crossing the RN ↔ Swift bridge needs a typed interface in
`src/native/types.ts`. Don't ship `any`-typed bridges.

## Pull request checklist

- [ ] PR title is short (under 70 characters); details in the body.
- [ ] Description names what changed and **why**.
- [ ] `npm run type-check` clean.
- [ ] `npm run lint` clean.
- [ ] `npm test` green.
- [ ] If you touched a Go service: `go test ./...` and `go vet ./...`
      green for that module.
- [ ] If you added a manifest, the `bootstrap.test.ts` parity check
      passes (every manifest has a corresponding stub or real handler).
- [ ] If you added a public type, the Swift / Go counterparts are
      updated in lock-step.
- [ ] If you broke a public API, a CHANGELOG entry under "Unreleased"
      explains it.
- [ ] If you touched UX, a 30-second screen recording in the PR makes
      review faster (paste a Mux / Loom link or attach a `.mp4`).

## Code style

- TypeScript: ESLint config in `.eslintrc.js`. Prettier rules in
  `.prettierrc`. Run `npm run format` if you want auto-fix.
- Swift: 4-space indent, `swift format` defaults. We use Apple HIG
  naming conventions.
- Go: stdlib formatting (`gofmt`/`go vet`). No third-party deps unless
  they're already pinned in the relevant module.

## Reviewing

- Reviews focus on: **scope**, **correctness**, **tests**, **clarity**.
- Style nits are fine but not blocking; lean on the linter.
- One blocking review is enough to land if the change is small. Two
  for anything that touches an ADR-level boundary.

## Reporting issues

- Bugs: open a GitHub issue with steps to reproduce, expected vs.
  actual, device + OS version, and (if you can) a small repro project.
- Security issues: please **don't** open a public issue. See
  [`SECURITY.md`](./SECURITY.md).

## Code of conduct

Be kind. Disagree with ideas, not with people. Reviewers and
contributors are humans; treat them as such.
