<!--
Thanks for the PR! Read CONTRIBUTING.md once if you haven't yet.
-->

## What & why

<!-- What changes, and why this is the right change. Aim for 2-5 lines. -->

## Approach

<!-- One paragraph on how. Skip if the diff is self-evident. -->

## Screens / recordings

<!-- If you touched UX, paste a 30-second recording or screenshots. -->

## Checklist

- [ ] `npm run type-check` clean
- [ ] `npm run lint` clean
- [ ] `npm test` green
- [ ] If a Go service changed: `go test ./...` and `go vet ./...` green
- [ ] If a manifest changed: `npm run manifest:lint` passes
- [ ] If a public type changed: TS / Swift / Go counterparts updated
- [ ] If breaking: CHANGELOG entry under "Unreleased"
- [ ] If architectural: ADR added under `docs/adr/`

## Risks / rollout

<!-- Anything reviewers should worry about. Feature flags? Migration?
     App Store implications? -->
