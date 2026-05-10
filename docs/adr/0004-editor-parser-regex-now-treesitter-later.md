# ADR-0004 — Editor Parser: Regex Now, Tree-sitter Later

- **Status:** Accepted
- **Date:** 2026-05-09
- **Deciders:** core team
- **Related:** `MASTER_PLAN.md` §9 (Go IDE Strategy), ADR-0001

## Context
The Go IDE needs syntax highlighting, an outline view, and lightweight
local diagnostics. The architectural plan (`MASTER_PLAN.md` §9) names
**tree-sitter** + **tree-sitter-go** as the on-device parser, and reserves
`gopls` for cloud-side semantic analysis.

Integrating tree-sitter on iOS requires:
- Vendoring the C runtime (`tree-sitter`) as a Swift package C target.
- Vendoring the `tree-sitter-go` grammar (also C).
- Writing a Swift wrapper that exposes `parse(source) -> Tree` and a small
  query API (`(function_declaration name: (identifier) @name)`).
- Setting up an SPM `cTarget` with header search paths, making the C
  symbols visible to Swift.

That is a focused but non-trivial task that benefits from a real Xcode
project + macOS toolchain to validate. Until that is in place, we still
need *some* on-device parsing so the editor experience can ship in
Phase 2 and so RN ↔ Swift bridge work has something concrete to call.

## Decision
Ship a **`RegexGoParser`** in `EditorKit` now, fronted by the
`SyntaxParser` protocol. It delivers:
- highlights for keywords, types, strings (including raw and rune),
  numbers, comments, operators, punctuation;
- outline for `package`, `func`, `func (recv) Method`, `type X struct`,
  `type X interface`, `type X = Alias`;
- a couple of cheap diagnostics (unbalanced braces, mixed tabs/spaces).

The protocol is `async` so the eventual tree-sitter implementation can
benefit from incremental parsing without changing callers.

## Consequences

### Positive
- Editor highlighting works on day one of integration with React Native.
- The parser interface is stable; switching to tree-sitter is invisible to
  the UI and to `EditorState`.
- Tests document expected behavior; tree-sitter must keep them green.

### Negative / Trade-offs
- Regex misses corner cases tree-sitter handles (nested generics, complex
  string escapes, partial files). We document this in code so contributors
  don't extend the regex to chase parity — they should integrate
  tree-sitter instead.
- Outline misses nested declarations and embedded types in interfaces.

### Forbidden by this ADR
- Adding *more* regex passes to chase tree-sitter parity. If a missing
  feature is important enough to add, integrate tree-sitter instead.

## Tree-sitter integration plan (post-MVP)

### Steps
1. Add an SPM C target `CTreeSitter` vendoring `tree-sitter` runtime
   (`lib/src/*.c` + `lib/include/tree_sitter/*.h`).
2. Add an SPM C target `CTreeSitterGo` with the generated parser
   (`tree-sitter-go/src/parser.c`).
3. Add an SPM Swift target `TreeSitterAdapter` that wraps the C API and
   exposes a Swift-typed parse / query interface.
4. Implement `TreeSitterGoParser: SyntaxParser` in EditorKit that uses the
   adapter.
5. Port outline extraction to a tree-sitter query
   (`(function_declaration name: (identifier) @name)`).
6. Keep `RegexGoParser` as a compile-time fallback for environments where
   the C lib doesn't link (e.g., specific test toolchains).
7. Switch `EditorState`'s default to the tree-sitter parser via a feature
   flag, with the regex parser available behind it for one release.

### Risks
- Binary size bump (~300KB stripped). Mitigation: ensure runtime + grammar
  are static-linked into the main app target only, not into extensions.
- Threading: tree-sitter parse trees are not thread-safe across mutations.
  Mitigation: keep parsing inside `EditorState`'s actor; never share
  `Tree*` across actors.
- Incremental parsing requires accurate edit reporting; we already store
  `OffsetRange` on `TextEdit`.

## Alternatives considered
| Option | Why rejected |
|---|---|
| **Skip on-device parsing entirely** | UI feels dead without highlighting; cloud round-trips are too slow for editing. |
| **WASM tree-sitter** | Larger size, slower start, no clear win over native C. |
| **Build a hand-written Go parser in Swift** | High maintenance burden; tree-sitter already exists. |
