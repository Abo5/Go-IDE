# ADR-0006 — Apache License 2.0

**Status:** Superseded (2026-05-10) by ADR-0008 Phase 2 — Codex is
now GPL-3.0-or-later because the Termux source was vendored in
verbatim. See `LICENSE` and `NOTICE`. The Apache text is archived as
`LICENSE.apache.bak` for historical reference.

The original ADR-0006 reasoning (patent grant + ML Kit / Jetpack
license alignment) still stands as a *technical* preference — but
it's outranked by the user's product decision to embed Termux
inside Codex, which forces GPL-3.0 propagation.

---

**Status (original):** Accepted (2026-05-09)
**Supersedes:** "License: TBD" placeholder in `LICENSE`.

## Context

Codex shipped its initial scaffolding under a `LICENSE: TBD` placeholder,
deferring the license decision until the architecture had stabilised
enough to know what we were licensing. We now need a final answer for
two reasons:

1. **Play Store publication.** A signed AAB requires a clearly stated
   license in the listing's "Open Source" or "Privacy" sections; an
   ambiguous license blocks listing review.
2. **External contributions.** Without a license, contributors cannot
   legally submit code — every PR is "all rights reserved" by default,
   which is hostile to the kind of community we want.

Three options were on the table:

| Option           | Pros                                                    | Cons                                                            |
| ---------------- | ------------------------------------------------------- | --------------------------------------------------------------- |
| **MIT**          | Maximally permissive; familiar to most contributors.    | No explicit patent grant; weaker against hostile patent claims. |
| **Apache 2.0**   | Permissive **and** explicit patent grant; widely used.  | Slightly heavier — requires `NOTICE` file and per-file headers. |
| **GPLv3 / AGPL** | Forces downstream openness.                             | App-store hostile (Apple/Google have rejected GPL apps before). |

## Decision

Adopt **Apache License 2.0**.

The patent grant in §3 is the deciding factor. Several of our
dependencies (ML Kit, Jetpack, gRPC) are Apache 2.0; matching reduces
license-compatibility friction with downstream users and avoids the
"MIT-licensed app embedding Apache code with no patent reciprocity"
asymmetry.

Per-file headers are NOT required by Apache 2.0 — only the `LICENSE`
and `NOTICE` files at the repo root. We will keep those at the root and
not pollute every source file with boilerplate.

## Consequences

- `LICENSE` now contains the full Apache 2.0 text (was `TBD`).
- A new `NOTICE` file lists the project's copyright line and surfaces
  third-party attributions.
- `docs/THIRD_PARTY.md` (to be added in a follow-up) will track the
  full dependency-license inventory; for now `NOTICE` highlights the
  major ones.
- Play Store listing should declare "Apache 2.0" in the data-safety
  form and link to the GitHub `LICENSE`.
- F-Droid eligibility: Apache 2.0 is on the FSF-approved list, so the
  app is eligible if/when we choose to submit. (No anti-feature
  concerns from the license itself; the cloud-build optional service
  may still warrant a "NonFreeNet" anti-feature tag — see
  `docs/PLAY_STORE_RELEASE.md` for that flow on Play.)
- Contributors retain copyright on their contributions and license
  them inbound under the same Apache 2.0 by virtue of §5 ("Submission
  of Contributions").

## Non-goals

- We are NOT adopting a CLA. The §5 inbound=outbound clause is
  sufficient for the project's scale; revisit if a corporate
  contributor needs a stronger paper trail.
- We are NOT relicensing existing dependencies. They keep their
  upstream licenses.
