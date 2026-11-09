# Building connected street blocks

**27 October 2026. Local production tooling; no new city completion claim.**

Use one explicit native inventory for several adjoining properties and their
connecting infrastructure. Collect references for the whole street, author its
property/component data, then run the existing construction builders and checks
as one resumable job. The first [pilot](block-production-pilot.md) is the Finance
Drive–Finance Close envelope within active Osu / OSU-01.

## Commands

```sh
# Read-only native inventory, reference dates, component gaps and work queue.
npm run city:block -- plan osu-finance-drive-close

# Rebuild changed stages, or resume after an interruption.
npm run city:block -- build osu-finance-drive-close

# Independently rehash all stage inputs and outputs, without rebuilding.
npm run city:block -- verify osu-finance-drive-close
```

`build` acquires the same exclusive `.cache/city-production/run.lock` as other
city jobs. An existing lease is a stop, not permission to steal it. It also checks
the active area and ordered batch in production state. `plan` does not select a
new area. No command deploys, downloads imagery, changes credentials, enables a
candidate map/terrain release or writes a player's saved life.

## Input and output contract

Author `docs/realism/blocks/<id>.json` with:

- Stable block, active-area and parent-batch IDs, review date and geographic bounds.
- Every intersecting native building and road, with an `assigned`, `context` or
  `excluded` disposition. Context/exclusion requires a reason. The rectangle is
  a construction envelope, not a legal locality/address denominator.
- Property and street component records: `planned`, `built-estimate` or
  `review-open`, source reference IDs and precise scope notes.
- Explicit unknown references, hidden elevations, surfaces, tenants and access.

The compiler rejects omitted/duplicate/unknown IDs and geometry that differs
from the native ledger witness. Polygon holes and entire crossing road/building
geometry remain exact. A rectangle inside a courtyard does not assign the
surrounding building. Road selection checks actual segments, not their bounding
boxes. Source labels and authored observations remain separate.

References may declare `native_binding` with a `bound`, `unbound` or
`context-only` status, a scope note, and typed published IDs/component names.
A bound record applies only to that native building or road and its listed
components: an observed neighbouring wing, raw OSM ID or roof cannot be silently
reused as a different facade. Unbound/context-only sources can remain research
leads, but cannot alone justify a `built-estimate`. Both the block compiler and
separately authored civic-frontage constructor enforce this rule. Existing refs
without structured scopes stay explicitly `legacy-unreviewed`; compatibility is
not retrospective photographic acceptance. See the [adjoining Gender-office
source hold](areas/osu-gender-source-review.md) for a concrete unresolved case.

Each used reference retains its exact URL, credit, rights and separate capture,
publication, upload and review dates. Missing/old capture evidence queues a
current-image task. Even a recent capture is not architectural acceptance or
permission to reproduce pixels. The compiler grants no public/private admission.

`build` writes `<id>.prepared.json`, a deterministic, source-hashed **construction
accounting file**, not an additional runtime model. Empty component slots become
explicit queued work; compilation does not manufacture unknown facades or mark
properties complete. The existing civic renderers and builders remain the actual
construction path until a reviewed spatial-package recipe replaces them.

## Resumable construction recipe

The trusted recipe runs native context, reference correspondence, road presentation, dated aerial roof evidence, civic components, component ledger,
Finance approaches, coastal connections, public spaces, distant assets, block
accounting and connected offline checks. Commands are defined in source code;
an input manifest cannot execute arbitrary commands.

The reference-correspondence stage rebuilds the Finance native-occlusion and
saved-pixel consistency report. It records conditional fits and unresolved camera
metadata; a numerical fit never assigns an appearance or approves construction.
Its source seed/report and tests are receipt-pinned. See the
[source review](finance-street-sightlines.md#two-view-saved-pixel-consistency--29-october-2026).
The correspondence check was the tenth stage. A pinned Finance road-presentation
stage now makes eleven, holding unsupported generic pavement/paint/wear before
civic construction; see [the source-bounded road brief](finance-road-presentation.md).
The dated aerial-roof-evidence stage now makes twelve, with offline capture/
projection/native checks before construction. Older stage receipts remain historical evidence.

Checkpoints live in `.cache/city-blocks/<id>/checkpoint.json`. Each passed stage
records real SHA-256 inputs and outputs. A stage is reused only when both still
match; changing a survey or damaging an output makes it rebuild. A failed stage
records failure atomically and resumes without discarding prior valid stages.
Concurrent input changes fail the stage rather than certify mixed generations.
Declared outputs imported by legacy runtime seed modules are excluded from that
stage's immutable input set and remain output-hash checked. After all stages,
receipts are checked again; later-stage invalidation reconciles in at most three
passes. A graph that does not settle fails without a passed checkpoint.

Local module imports are discovered without executing code using the pinned
build-only `es-module-lexer`. Recipes additionally declare non-module inputs,
including native archives, survey JSON, model binaries and fixture data.
Computed file/import paths must be declared when extending a recipe. The parser
was already installed transitively; it is now an explicit development dependency.
No browser bundle or game dependency is added by this tooling.

The shared civic builders still rebuild their full existing outputs when changed;
this is not yet an incremental renderer or per-property asset compiler. The job
does not bundle Vinext or restart a preview. Run the normal production build and
connected player review when runtime outputs change before claiming a playable
release. Initial full preparation is not a throughput benchmark.

## Parallel contributor work

Use separate owners for bounded files: reference gathering, property manifests,
component models and integration/checks. Agree stable source IDs and interfaces
first. Workers can prepare independent evidence and model files concurrently;
one integration owner runs the shared builders and updates global checkpoints.
Keep current-area scope and the exclusive production lease. Additional agents
do not justify overlapping writes, duplicated ownership or moving to another town.

## Gates and next work

Existing native ownership, collision/floor agreement, resource caps, public routes
and privacy rules stay mandatory. The current connected civic/Castle package is
near its vertex cap; partitioning it into bounded spatial packages remains open for live residency.
Splitting does not free headroom under the aggregate connected-geometry gate.
Do not raise the gate or call an unstreamed accounting file a streamed package.

Before accepting this block, finish every assigned property's evidence-backed
exterior and environment, connecting infrastructure and appropriate activities;
then verify a signed-in arrival → approach → activity → explicit stop → return →
save/resume visit. Current imagery, unmapped records, block/address reconciliation,
full-city performance, phone and multiplayer acceptance remain separate open work.

Measure completed, reviewed properties/streets per batch and actual stage reuse
before predicting city delivery dates. Generated counts alone are not completion.

The Finance recipe now includes `road-furniture-evidence` after road presentation:13 resumable stages. See [roadside source review](finance-road-furniture.md) for the scoped candidate hold and unchanged neighbouring placements. Historical stage counts above describe their recorded checkpoints.
