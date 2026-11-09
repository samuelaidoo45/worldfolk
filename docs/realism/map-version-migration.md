# Map release compatibility and migration

**Local preparation, 24 October 2026. Active release remains `accra-v1`.**

The [shared release definition](../../public/game/map-release.js) now selects
the same immutable data path, source fingerprint, zoom range and gameplay
envelope for client tiles/search/routing and authoritative server map services.
`map-region.js` and the style use that definition. `config.js` retains its v1
path hint for older clients; new code validates the hint instead of treating it
as authority to choose another dataset. Request parameters never select server
asset paths. Map release IDs/hashes are public compatibility metadata, not
credentials or authorization.

## Implemented protection

- Game HTTP requests/responses exchange `X-World-Map` and `X-World-Map-Source`.
  Mismatched or partial identities are rejected before a player mutation.
- Socket connections carry public release metadata in the URL, and the welcome
  message identifies the server release. Incompatible welcomes never publish
  players; incompatible saved socket attachments cannot move or checkpoint.
- Untagged older clients/attachments remain compatible only with the **exact
  legacy v1 source**. They cannot implicitly opt into a future regional map.
- The client stops movement/actions and holds the prepared-entry cover on a
  detected mismatch. Reload is an explicit action; the compatibility handler
  does not randomly relocate the player or change their home, money or inventory.
- Routing workers reject graph URLs outside the selected same-origin release.
  Existing session, origin, JSON and authoritative movement checks remain in place.

Changing the selector requires rebuilding/restarting both client and Worker.
Do not change a live environment variable or browser config to switch only one
side, and never overwrite an immutable prefix. Existing authored source IDs and
old source archives remain available for provenance.

## Candidate coverage problem

The [generated migration plan](map-migration-plan.json) checks that the native
witness and ownership report refer to the exact candidate inputs. It reports
review work, never activation approval. Reproduce it with:

```sh
node scripts/city/plan-map-migration.mjs \
  --active public/maps/accra-v1/manifest.json \
  --candidate .cache/city-production/bundles/accra-20261022-v3/manifest.json \
  --witness docs/realism/regional-map-native-context-audit.json \
  --ownership docs/realism/regional-map-compatibility.json \
  --output docs/realism/map-migration-plan.json
```

The historical v2 display excluded a southern legacy strip. The fresh retained v3
candidate now contains the old display envelope; the planner reports **zero excluded
strips**. The [legacy audit](legacy-source-coverage.json) classifies the old source:
2,224 buildings and 48 localities lie wholly outside the native regional polygon.
Fresh support is extracted from the pinned country PBF, including 2,226 legacy-only
building records, separately from 689,952 region-intersecting records. Differences
between snapshot counts do not prove construction or demolition.

Rectangle containment and classified source counts alone do not prove every old
route/place remains usable. Native edges and the packaged inventory are verified;
source-ID change dispositions and actual gameplay on expanded coverage remain open.
The 29-area denominator, active v1 geography and saved lives are unchanged.

## Whole-source snapshot comparison

The comparison covers **every released source record**, separately from the
494 claimed authored IDs. It uses a disk-backed SQLite signature index (8 MiB
cache, 512 MiB page limit), a bounded candidate decoder and legacy chunks of at
most 50,000 records. Source bytes and recipes are fingerprinted before and after
processing. Failures preserve the prior report; completed details are published
before the report that hashes them. No player records are inputs.

```sh
.cache/city-map-tools/bin/python scripts/city/compare-map-snapshots.py \
  --active public/maps/accra-v1 \
  --candidate .cache/city-production/accra-20261022-retained-candidate \
  --source-pin docs/realism/map-source-candidate.json \
  --output docs/realism/map-snapshot-comparison.json \
  --details .cache/city-production/map-snapshot-changes-v3.csv
```

Both geometries are clipped to the old gameplay envelope. Exact normalized
contours retain holes and ignore polygon winding/start vertex; road direction
is compared independently. Additional context outside the old area cannot alone
make an extended road appear moved. Missing keys, geometry, legacy property and
orientation differences remain explicit. Duplicate IDs are not arbitrarily
resolved. Legacy POI/locality numeric IDs lack native namespaces; even a unique
published-key match does not certify old node/way/relation identity. Changed
surface/default values may reflect extraction changes rather than real works.
These records guide dispositions and route tests; they do not approve migration,
photographic accuracy, demolition or physical street changes.

## Persistent provenance contract — local, 24 October 2026

Positions now carry `life_json.mapRelease = {id, sourceSha256}`. New ride/bus/
terminal journeys and flights independently carry the same descriptor. New
characters are tagged at registration. A successful ordinary life write or
movement checkpoint tags a compatible historical v1 save without changing its
coordinates, money, belongings, home, rest or revision rules. This uses the
existing JSON column; there is no schema migration or blanket database rewrite.

A missing descriptor means **exact legacy v1**, never the current selector. A
newer map cannot adopt an untagged pending trip merely because its position has
been tagged. Invalid, partial, null or mismatched descriptors fail closed. Empty
legacy socket journey flags remain compatible; active compact journeys preserve
provenance. HTTP checks run before requesting a live checkpoint; mismatched saves
return `MAP_SAVE_MIGRATION_REQUIRED` without moving or respawning anyone. Room
checkpoints also compare the persisted release in SQLite atomically, alongside
session, revision and movement-time guards. A metadata transition racing an old
socket cannot be overwritten, even if a faulty transition forgot to bump revision.
An incompatible reloaded socket discards pending movement and closes with code
4005; the client holds entry/controls with an explicit migration message.

This also defines the safe **rollback hold**: a save written on a newer release
is retained verbatim and cannot be interpreted by v1. Account sign-in remains
available; gameplay resumes after an explicit reviewed transition. It does not
choose a substitute home or erase an expanded-area position. No conversion of
existing records to v3, route re-planning or regional activation has occurred.

Focused tests execute the actual SQLite predicates and bundled HTTP handler
against disposable in-memory boundaries; no production account or local saved
profile is a fixture. The provenance metadata is public compatibility data,
server-selected and ignored if supplied in an action payload. It is not an
access token. Life/action responses consistently include release headers.

## Offline transition and rollback primitive — 24 October 2026

The [transition engine](../../scripts/city/saved-map-transition.mjs) implements
review planning, an atomic SQLite write and an inverse rollback. It is an offline
library with no CLI, database discovery, provider connection or runtime endpoint.
No existing database/schema has been changed. The explicit journal initializer is
used only on disposable in-memory fixtures; it is not an instruction to initialize
shared local state or D1.

A review packet binds immutable source/target IDs and source hashes, the exact
current saved-map state, the target anchor and accepted evidence for access and
persistent references. Active rest/work require their own evidence. The accepted
review checksum must come from a trusted operator or future acceptance registry;
a caller supplying a packet and matching checksum has **not** proved authorization
or geographic correctness. The synthetic packets in tests approve no real map.
Review packets/ready plans contain private saved life: never publish or log them.

The engine revalidates a plan, starts an immediate transaction, compares the
current revision, JSON, position and movement/action clocks, inserts a receipt and
conditionally updates only map/location fields. A conflict changes nothing. A
failed write removes the journal entry too. Retrying the same accepted ID returns
its receipt without overwriting later play; reusing it for another plan fails.
Revision and movement time advance so an old socket cannot replay its checkpoint.
A nested transaction failure never rolls back a caller-owned transaction.

Receipts retain before/after virtual anchors and integrity hashes, not old wallet,
inventory, home, activity snapshots or credentials. Rollback reviews the **current**
save and preserves subsequent earnings, purchases, possessions and activity. A
player already inside the older envelope stays at their current location. A
player in expanded geography is held verbatim until a state-matched explicit
choice authorizes return to the journaled pre-transition anchor. No arbitrary
replacement coordinate is accepted. Active rest, shifts or journeys prevent that
relocation until separately finished or explicitly stopped. One inverse is allowed
per original transition; player deletion cascades its private location journal
when SQLite foreign keys are enabled.

Pending transit/flight cannot inherit provenance from the position. Transit needs
separate accepted evidence retaining the exact route geometry in both releases;
flight needs terminal evidence. Trip identity, fare, progress and times survive
unchanged. Missing, stale or different-geometry witnesses hold the save rather
than silently re-plan, cancel or charge again. Native route witnesses are now generated by the offline tool below, but actual
saved-trip review and terminal witnesses remain open. No packet is automatically
accepted for a player.

Repository checks pass: **257 smoke tests**, maintained documentation links and
file safety. No app rebuild is needed for this offline-only change.

Fourteen disposable SQLite regressions cover forward/inverse preservation,
concurrent movement/life writes, replay, journal corruption, partial failure,
expanded recovery choice, pending journeys, old socket predicates, nested
transactions and deletion. Combined with existing provenance/handler/planner
checks, **23 focused tests pass**. Run them without signing in:

```sh
node --test tests/saved-map-transition.test.mjs tests/map-save.test.mjs \
  tests/map-save-handler.test.mjs tests/map-migration.test.mjs
```

This is not a production migration: D1 schema/atomic adapter, an authorized
operator path, checkpoint/session coordination, player recovery UI, shared-ride
coordination, real native evidence acceptance and regional gameplay tests are
still required. No records have been converted and v1 remains active.

## Native and packaged route retention — 24 October 2026

The [offline witness](../../scripts/city/route-retention-witness.mjs) checks a
saved polyline against directed graph topology, without snapping, re-routing or
changing its coordinates. It matches the complete intermediate shapes of packed
edges. Native node identity prevents joining disconnected bridge/road crossings
that happen to have the same coordinates. Driving flags and incoming-way turn
restrictions apply; walking uses its separate access flag. The existing shared
T3 works cordon remains closed, including segments with both endpoints outside.

Matching uses the released graph packer's **six-decimal, ties-to-even** encoding.
This is an explicit quantization tolerance, not surveyed sub-metre agreement.
Adjacent points that collapse at this precision stay held. The original saved
geometry hash is retained verbatim. An inserted/moved native vertex, missing
segment, changed permission or disconnected chain may hold a journey even when
a newly computed alternative route exists. The tool never adopts that alternative
silently. Validation/state/edge/shape/input-size budgets bound offline work; this
module is not imported by the browser or the game frame loop.

The [public control runner](../../scripts/city/verify-map-route-retention.mjs)
binds the exact active binary, target native graph/provenance, native audit recipe
and result, source/date pin, and target binary inventory to hashes. Inputs are
rechecked before publication. The target graph is witnessed against the native
22 October source; both actual packed binaries are checked separately. Output is
atomic and cannot replace map assets or its inputs. No accounts or saved player
rows are read. Reproduce the public controls with:

```sh
node --max-old-space-size=768 scripts/city/verify-map-route-retention.mjs \
  --active public/maps/accra-v1 \
  --candidate .cache/city-production/accra-20261022-retained-candidate \
  --bundle .cache/city-production/bundles/accra-20261022-v3 \
  --audit docs/realism/regional-map-native-context-audit.json \
  --pin docs/realism/map-source-candidate.json \
  --output docs/realism/map-route-retention-controls.json
```

[All four controls](map-route-retention-controls.json) retain their paths in the
active binary, audited target native graph and target binary: the historical
Lokko–State House polyline, Mall–Airport View driving, Villaggio–Mall walking and
Airport View–T3 public approach driving. They contain 436 route points and 432
native target edge traversals in total. The final run took 8.946 seconds with peak process
RSS 538,132,480 bytes under a 768 MiB Node heap cap. These are offline construction
costs, not frame timings or a measured phone-memory budget.

Eleven new regressions plus the 14 transition regressions pass (25 focused
checks). Repository verification passes all **268 smoke tests**, maintained-doc
links, file safety and whitespace checks. No production build is required for
these offline-only files. They exercise permissions, no/only turns, coincident disconnected nodes,
full curves, packed views/offset corruption, closure crossings, encoding ties,
missing routes and altered source/audit/package/date pins. A route witness remains
**evidence, not acceptance**. These four public controls do not cover arbitrary
saved journeys, physical vehicle/building clearance, current street imagery,
property ownership/rest/work references, private access or terminal catalogues.
The trusted operator/registry must bind actual trip state and accepted evidence
before the transition planner can use it. v1 stays active.

## Saved-reference catalogue and source lineage — 24 October 2026

The [public catalogue](saved-reference-catalog.json) records 137 map locations,
four game homes, 31 professions, 93 assignment steps, 19 distinct workplaces and
three game air terminals. Public marker, property-door and terminal coordinates
remain separate. The [read-only resolver](../../scripts/city/saved-reference-catalog.mjs)
binds review to the exact saved-map state and catalogue hash. It inventories
selected/owned homes, current/start/rest places, job/shift steps and pending
terminal/ride references without changing a life. Legacy defaults are explicit;
unknown properties/jobs, foreign-owner access, orphaned rides, unresolved grid
aliases and mismatched rest/shift references remain held. Resolver output for a
real player is private: never publish or log it. No automatic wake-up, property
removal or substitute place is introduced.

The [lineage report](saved-reference-lineage.json) verifies the complete source
audit's fingerprints and compares runtime home contours with both snapshots.
All four retain the exact normalized contour; three have unchanged old physical
properties and one has additional mapped tags. Catalogue entrances are
1.9991–2.0050 m outside their **own** outline edges. This is not clearance from
neighbouring buildings, fences, water, terrain or a complete approach route.
Of 45 named grid aliases, 34 retain a unique exact named source position and a
typed candidate native reference. Legacy search lacks native namespaces, so
historical native identity remains unproven. Eleven authored/missing aliases
need review; no nearest-name or arbitrary numeric ID is adopted. Game properties,
jobs and terminals remain fictional; no real admission or ownership is inferred.

Public-only reproduction (no account or saved database):

```sh
node scripts/city/build-save-reference-catalog.mjs \
  --output docs/realism/saved-reference-catalog.json
python3 - <<'PY'
import json
from pathlib import Path
catalog = json.loads(Path('docs/realism/saved-reference-catalog.json').read_text())['catalog']
owners = [{'id': 'saved-home:' + h['id'], 'sourceIds': [h['buildingId']]} for h in catalog['homes']]
Path('.cache/saved-map-transition').mkdir(parents=True, exist_ok=True)
Path('.cache/saved-map-transition/home-owners.json').write_text(json.dumps(owners))
PY
python3 scripts/city/audit-map-candidate.py \
  --active public/maps/accra-v1 \
  --candidate .cache/city-production/accra-20261022-retained-candidate \
  --source-pin docs/realism/map-source-candidate.json \
  --output .cache/saved-map-transition/home-source-audit.json \
  < .cache/saved-map-transition/home-owners.json
python3 scripts/city/audit-save-reference-lineage.py \
  --catalog docs/realism/saved-reference-catalog.json \
  --home-audit .cache/saved-map-transition/home-source-audit.json \
  --active public/maps/accra-v1 \
  --candidate .cache/city-production/accra-20261022-retained-candidate \
  --bundle .cache/city-production/bundles/accra-20261022-v3 \
  --pin docs/realism/map-source-candidate.json \
  --output docs/realism/saved-reference-lineage.json
```

The audit exposed a gameplay contract error: old life-API work/activity hubs at
Makola, Kaneshie and National Theatre were hundreds of metres from map markers.
[Shared public coordinates](../../public/game/place-coordinates.js) now drive
validation and the generic movement catalogue. Specific interior doors, property
permissions, terminal boarding and the roadside counter's 22 m rule remain
separate. Lookup is built once; no map query, fetch, geometry generation or frame
work is added. Bundled-handler checks accept all 31 professions at their canonical
workplace, reject displaced hubs and preserve parking/shift/counter requirements.
No saved position or property is rewritten by the correction.

Eight catalogue/resolver/geometry and six bundled-handler checks pass; with the
14 transition regressions this is **28 focused checks**. All **279 smoke tests**,
docs/file checks, whitespace and production build pass. Restored preview serves
the game and exact shared module on3002 (HTTP200). No signed-in full-playthrough
or phone acceptance is claimed by these checks. Actual saved-position /
approach clearance, owner/invite review, journey acceptance, D1 integration,
regional activation and physical-phone acceptance remain open.

## Public entry and explicit alias follow-up — 24 October 2026

The [access record](public-entry-access.md) adds the full143-anchor packaged
collision cohort: all current136 real public arrivals, four home entrances and
three game terminals. Every retained endpoint is clear in active and target
contexts.130 direct paths,11 replayed curves and two alternate mapped-node
approaches are witnessed under the current flat-ground contract. Alternatives
are offline evidence; runtime selection is unchanged. Geometry refresh failures,
missing tiles and changed fingerprints remain held. This does not establish
water/terrain/traffic/trunk clearance or physical/public/private admission.

The [explicit alias report](saved-reference-alias-bindings.json) supplies maintained
model/field bindings for all11 aliases unresolved by the earlier named-grid test.
All13 distinct claimed shapes retain their source contours, including Polo's
land-use field and the two aliases sharing the cathedral. The old raw named-grid
report is retained; this follow-up does not pretend to recover missing historical
search namespaces or grant access. No IDs, colliders or saved positions change.
Thirteen new regressions plus native-query/reference tests pass (25 focused).
See the access brief for bounded search, full replay, source pins and reproduction.

## D1 transaction adapter — 24 October 2026

Local, internal implementation: [adapter](../../server/maps/saved-map-transition.ts),
[additive migration](../../drizzle/0012_map_transition_journal.sql) and
[actual workerd/D1 tests](../../tests/d1-map-transition.test.mjs). The schema file
is generated and reviewed, **not applied to shared local or production state**.
No game endpoint, approval writer, role grant or map activation is registered.
The ads administrator does not acquire map-transition authority.

The registry defaults to pending. A separately approved, unexpired record must
bind the player, exact save-state hash, accepted evidence hash, both map source
identities, inverse receipt ID and any exact-state recovery choice. A packet
with its own checksum cannot approve itself. Plans expire after five minutes;
registry expiry and revocation are rechecked in SQL when the transaction commits.
Hashes establish integrity, not independently verified geography or player consent.
The future workflow must authenticate the operator and attest actual player choice.

The adapter uses a primary-first D1 session and one four-statement batch: claim a
unique minimal receipt under all preconditions; update the exact expected player
row; require the complete post-state; read the receipt. The post-state check
aborts even if a player-update trigger silently ignores the write. A per-attempt
claim ID prevents duplicate retries from rewriting newer progress. One approval
can produce one receipt, and one forward receipt can have one inverse. This uses
D1's documented [transactional batch and session APIs](https://developers.cloudflare.com/d1/worker-api/d1-database/).
No SQL transaction statements are carried over from the offline SQLite adapter.

Receipts contain virtual anchors, hashes and approval identity, without full
life snapshots, wallet/inventory, session tokens or passwords. Private plans
must not be logged or returned publicly. Review and receipt records cascade when
the player is deleted. SQL values are bound; identifiers come from a fixed
column list. Transaction errors expose a generic code, without SQL/private values.
The scoped OWASP review covers these boundaries; it is not a full-platform audit.

Thirteen actual D1/workerd tests pass: atomic writes and harmless retries;
unapproved/expired/mismatched reviews; concurrent duplicate and competing plans;
checkpoint/revocation/expiry races; failed or silently ignored writes;
receipt-trigger races; latest-life inverse and stale checkpoints; independently
bound expanded-position choice; private-record cascade; pending schema defaults;
stale/tampered plans; original-receipt substitution/corruption; caller mutation
during an awaited read. All14 existing SQLite contract checks also pass. Tests
use synthetic evidence and in-memory storage; they approve no real player or map.

```sh
npm run test:d1
node --test tests/saved-map-transition.test.mjs tests/contributor-tooling.test.mjs
./node_modules/.bin/tsc --noEmit --allowJs --module esnext --moduleResolution bundler --target es2022 --skipLibCheck --strict --types node,@cloudflare/workers-types server/maps/saved-map-transition.ts
```

Remaining: reviewed operator authorization and private evidence acceptance,
live room/session handover and shared journeys, player recovery UI, explicit
schema rollout, and actual regional forward/inverse gameplay. The adapter alone
does not change the active map or permit live migrations.

## Remaining migration work

This compatibility layer is **not a completed saved-life migration**:

1. Establish retained legacy source coverage and a non-shrinking playable envelope,
   or an explicit recovery choice for an unsupported saved position.
2. Complete the authorized operator workflow around the locally tested D1 adapter
   and reviewed additive schema, with live checkpoint/session coordination.
   Independently certify position, persistent-reference and pending-trip evidence.
3. Implement the player-facing expanded-position recovery choice and shared-ride
   coordination; verify inverse rollback on the actual regional build. The offline
   hold/recorded-anchor choice does not yet make this a production recovery flow.
4. Resolve the missing T3 cover/non-building ownership dispositions. Absence in
   the new snapshot is not evidence that an authored structure was demolished.
5. Package the reviewed new prefix and cache rules, then test search, routes,
   arrivals, collisions, resume and multiplayer on the actual regional build.

Current legal/community coverage, reference-verified appearance, shared terrain
grounding and whole-city/device acceptance remain separately open. No runtime
terrain activation or city completion follows from a successful handshake.

## Earlier compatibility verification

```sh
node --test tests/map-release.test.mjs tests/map-migration.test.mjs tests/session-stability.test.mjs
GAME_TEST_URL=http://127.0.0.1:3002 npm run test:api -- tests/map-release-api.test.mjs
```

The API checks use no cookies/accounts/SQL writes: incompatible requests fail,
compatible unauthenticated requests still fail authentication, and foreign-origin
or non-JSON requests remain rejected. Do not run unrelated API fixtures against
an existing saved development profile.

Final local evidence: **216 smoke tests**, **22 focused protocol/planner/session
checks**, **three live API tests**, and build pass. The signed-in browser verifies
prepared home restart, retained displayed balance/home/inventory, 2D→3D switching,
short movement and a live district connection without console errors. Restart
was an explicit test action because the character was already at the death screen;
it was not caused by a migration. These checks are not a complete playthrough or
a new frame-time/physical-phone acceptance. Nothing has been deployed.

Security review was scoped to the new compatibility boundary: asset paths stay
server-selected; public release metadata does not replace authentication,
member ownership, same-origin checks or movement validation. The live API tests
exercise rejection and existing authentication/origin/JSON requirements; this
is not a fresh audit of every application endpoint.
