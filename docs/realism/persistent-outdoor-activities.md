# Persistent outdoor activities and the Finance frontage

29 October 2026 · Osu / OSU-01 · construction-life integration.

## Implemented behavior

Outdoor sitting, photo poses, watching and dancing now save a stable activity ID
and start timestamp in the existing player `life_json`. The 193 existing supported
catalogue IDs keep their names and geographic positions, including IDs containing
colons. No new attraction, image binding, public admission or construction
completion credit follows from this state feature.

Starting an activity requires a registered session, a known pose activity,
walking mode, the matching floor, and a position within 0.4 m of its existing ring.
Rest, work, flight, transit, death and pending initial exploration prevent starts.
The server ignores supplied player IDs, poses, timestamps and coordinates.
An optimistic revision/last-move/position condition prevents a late move from
starting an activity at a stale position. Existing origin, session and request
size checks remain in effect; SQL uses bound parameters.

The activity survives normal refresh, account logout/login and vitals updates.
It has no automatic expiry. E/Stand up/Stop activity explicitly clears it.
Repeated stop is harmless. HTTP and real-time movement stay locked until then;
chat and account communication remain available. Death/respawn still follows
the existing survival rules and clears the activity on respawn.

The client restores the pose from the current catalogue at the saved location
and floor, never by teleporting to a catalogue entry. An obsolete or incompatible
record offers a stop action without inventing a substitute pose. The selected
camera mode is retained. Public updates expose only the supported activity ID,
which other players resolve to the existing animation. Peer pose lookup is cached
on player updates, not surveyed in the frame loop. No new polling timer or GPU
resource is introduced.

Remote animation throttling previously allowed a raised floor to be added again
on frames without a fresh animation update. The new placement retains the last
animation-relative bob and applies world elevation/seat offset once per frame.
This prevents cumulative height drift without changing the existing animation
cadence or resetting the player's saved elevation.

## Saved geography and boundaries

The saved-reference catalogue includes these 193 bounded activity records with
their positions and floors. Unknown active IDs are held for review. A future map
transition requires independent `active-outdoor-activity` evidence, and rollback
recovery cannot silently relocate a player with an active outdoor activity.
Existing life fields, inventory, money, activity IDs, native IDs and released
map identity are preserved. There is no SQL migration or shared-state reset.
The active map and prepared-but-disabled DEM remain unchanged.

The Finance photo/visit point remains on its existing public approach. Saving a
pose does not open gate node5759914279, change its permissive access, enter the
guardhouse, or establish private-office admission. Gate span/current operation,
drain ends, ordinary rear-building binding and current exterior imagery remain
construction gaps in the same Osu block.

## Verification and limits

- Four offline activity checks cover all supported rings, proximity/floors,
  incompatible modes, durable restore, stale peer poses and 600 render frames with
  throttled animation on an 11 m floor.
- Forty-six focused activity/session/saved-reference/transition checks pass.
- Three explicit integration tests run actual authentication/game handlers,
  signed-in synthetic accounts, fresh in-memory D1 and an actual `WorldRoom`
  WebSocket. They cover reload/login/vitals, explicit/idempotent stop, ownership
  and origin rejection, invalid location/floor/driving, obsolete-record recovery,
  socket movement locks, resumed movement and a later persisted checkpoint that
  cannot resurrect the stopped pose. They do not touch `.wrangler/state` or real
  accounts. See [fixture instructions](../contributing/testing.md#persistent-outdoor-activity-integration).
- 292 connected / 548 smoke checks and the production build pass. Geometry remains
  connected 499,944/500,000 vertices, western 18 draws, all LOD gzip 6,474,012/6,500,000 bytes.
  There is no new model, texture, light, draw call or frame callback.

This is source/API/state evidence. Browser control still reports disabled and
the native Mac capture is locked, so full rendered arrival/pose/stop/return and
signed-in browser save/resume acceptance remain open. There is no physical-phone
or smooth-FPS claim, current-image certification, complete block/town or release.
No commit, push or deployment was performed.

## Current-reference research retained separately

The official [6February2026 Finance relocation notice](https://www.mofep.gov.gh/news-and-events/2026-02-06/relocation-of-the-ministry-of-finance-to-kanda)
and indexed [20July2026 Tourism annex handover record](https://www.motcca.gov.gh/government-strengthens-tourism-culture-and-creative-arts-sector-with-handover-of-former-ministry-of-finance-facility/)
provide institutional context, not a usable current appearance binding for the
unresolved rear plate or drain ends. Direct Tourism retrieval failed TLS
certificate verification; no security check was bypassed and no new image was
inspected from it. Publication, image capture and review dates remain distinct.
These leads add no appearance reference or accepted property to the inventory.


Final provenance verification: all9stage receipts /1,238input-output pins,
673reference-lineage input hashes and26served files match. The previous local
preview watcher exited after a verified missing `dist/client/maps` directory
while the production build replaced output. Its terminal exit and connection
refusal were confirmed before restarting port3002with existing persisted state.
Stop/restart only an owned preview when necessary around future output rebuilds;
a tool observation timeout alone is never an exit signal.
