# Osu construction and world stability release — 9 November 2026

## Scope

Publish the accumulated Osu civic/coastal construction through checkpoint `osu-01-valco-paired-road-edge-reviewed-datum-held`, together with connected approach/collision, persistent activities, saved-map compatibility, world entry and rendering/streaming fixes. Includes original construction data, generated near/packed/environment assets, source registers and the resumable town/block production tools. The active geography remains `accra-v1`; prepared regional maps and DEM terrain are not activated.

The Valco supermarket tree, walkable approach and 225.54 m² of selected connected paving are integrated. Concrete parking-control blocks and disputed carriageway/kerb changes remain prepared/held. The later three-slot-drain observations are research in progress and are not part of this runtime release. Historical imagery is labelled; no current whole-property, Osu/full-city completion or physical-phone acceptance is claimed.

## Pre-publication verification

- `npm run check`: file guard, documentation links and **871/871** offline smoke tests pass.
- `npm run build`: Worker and static build pass.
- Disposable `tests/d1-map-transition.test.mjs` and `tests/precinct-activity-d1.test.mjs`: **26/26** pass, including real handlers, WebSockets, activity persistence and save protections. No live player fixtures.
- `node scripts/city/block-build.mjs verify osu-finance-drive-close`: every recorded stage input/output receipt reproduces.
- All **14,785 public files /231,557,914 bytes** exactly match the production build. Source pins and 69 static/human binary hashes reproduce.
- Official checksum-verified Gitleaks 8.30.1: proposed files and reachable history pass after reviewing 63 generic-key false positives. Eight path-specific entries permit only 11 exact verified source-checksum matches. An unreviewed synthetic key in the same allowlisted file is still detected.
- Built Chrome launch/menu, near and packed Osu construction views reviewed; no recorded errors/warnings in those model views. Responsive launch/menu/auth controls reviewed separately. Local session is signed out; no new full signed-in browser gameplay or physical-device/FPS acceptance.

## Database and rollback

Before mutation, the production schema was compared with migrations 0000–0011 in two disposable in-memory SQLite databases. Table columns/defaults, foreign keys and indexes (names, uniqueness and columns) match exactly. The live ledger stopped at0005 despite that schema already being present. Entries0006–0011 were recorded as an existing-schema baseline without replaying their SQL, including the old advertising refund/reset. No balances, accounts or advertising records were rewritten by that reconciliation.

Only additive migration `0012_map_transition_journal.sql` was then applied, creating review/receipt tables and indexes. No map transition or player migration was performed. Cloudflare Time Travel returned a pre-mutation recovery bookmark, retained privately outside source control. Automatic approval review rejected a full local database export, so no production/player dump was exported. A code rollback can retain the unused additive tables; database restoration is a separate maintainer operation.

Previous production Worker version: `69f8daff-c58f-44f2-a48b-18ad563eedb9`. Deployment revision, resulting version and live checks will be recorded after publication.
