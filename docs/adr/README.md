# Architecture Decision Records

Each ADR captures a significant architectural decision for Codex. Format
loosely follows Michael Nygard's template.

| #    | Title                                              | Status   |
|------|----------------------------------------------------|----------|
| 0001 | Hybrid Architecture: RN UI + Swift Core + Go Cloud | Accepted |
| 0002 | No Linux Emulator: Custom Command Runner Instead   | Accepted |
| 0003 | TerminalKit as a Separate Swift Package            | Accepted |
| 0004 | Editor Parser: Regex Now, Tree-sitter Later        | Accepted |

When proposing a new decision: copy `0001-hybrid-architecture.md`, bump the
number, set `Status: Proposed`, and open a PR.
