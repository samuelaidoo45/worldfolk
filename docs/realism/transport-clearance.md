# Public transport: Lokko Street clearance

Status: **locally repaired and replayed, 24 October 2026**. This closes the
reproduced WF-028 journey failure; it is not all-city transport or phone acceptance.
No deployment was performed.

## Reproduction and cause

A signed-in 4× outside-view tro-tro from the Osu / El Cabrón approach to State
House stopped indefinitely on Lokko Street beside a native building. Skip ride
worked, but the unskipped journey failed. An offline replay using the active
`accra-v1` graph and actual zoom15 building/road tiles reproduced it for the
6.96 m bus, 5.25 m minibus and sedan. A smaller vehicle alone did not solve it.

All three stopped beside building1767891342 after easing from the default
1.6 m right-hand offset to zero. The route centreline still lacked forward
clearance; the old recovery clamp prohibited any checked movement beyond zero.
This is evidence about the active map/collision implementation, not a claim
that the physical street or building changed. Native source dates remain those
of the active 8 October map; no new image acceptance was assigned.

## Correction

`traffic-routing.js` retains a preferred lane and permits a temporary passing
offset down to −1.6 m, only when mapped carriageway width and alignment support
the vehicle. Missing road evidence or insufficient width leaves the vehicle
waiting. Each lateral movement is swept through the existing full-vehicle
building collision checks and checked against pedestrians and vehicles. Nearby
oncoming traffic prevents entry; returning to the right remains possible.
Negative offsets limit forward speed to6 m/s. Lane changes are frame-rate
independent at0.8 m/s of simulation time. Fast-forward uses the same small steps.

Return-to-lane clearance checks run at most twice per simulation second and use
at most32 short forward sweeps over12 m, respecting native route corners.
Immediate movement/contact checks remain active every step. Geometry, walls,
map data, route progress validation and player save state are not bypassed.
No new renderer, GPU context, assets or network service is introduced.

## Verification

- Reproducible fixture:51 route vertices,149 building polygons and69 road features
  from12 pinned local tiles, with graph/tile hashes and OSM credit. Build it with
  `node scripts/benchmarks/build-transit-clearance-fixture.mjs`.
- Native-geometry tests complete the entire1,769.65 m route for bus, minibus and
  car. Every returned pose remains outside the loaded building colliders and
  each vehicle returns to its preferred lane. No teleport around the obstruction.
- Synthetic cases preserve stopping for walls, unknown/narrow carriageways and
  oncoming vehicles; safe rightward recovery remains possible when one appears.
- Signed-in Chrome replay: explicitly selected El Cabrón, booked the State House
  tro-tro, observed pickup/4× outside view, and reached Castle Road with State
  House interaction and normal walking/vehicle controls restored. **Skip ride
  was not used.** No console errors were captured.
- Valid60-second desktop capture,1728×902, device DPR2 / game pixel ratio1.25:
  5,169 settled intervals, p50 8.5 / p95 13.6 / p99 35.3 / maximum98.9 ms,
  10 over50 ms and zero over100 ms. Startup maximum81.4 ms. Nine browser long
  tasks, maximum102 ms. This capture covers pickup and early transit; arrival was observed later,
  outside the timed window. It is not a
  like-for-like speedup comparison with the prior Osu walking capture.

All235 smoke checks and15 focused traffic tests pass; the production build passes.

Local ignored proof: `review-artifacts/lokko-transit-repaired-20261024.json` and
`lokko-transit-repaired-arrival-20261024.png`; earlier obstruction proof is retained.

## Remaining acceptance

Residual long frames remain. Stadium construction submissions of569.2 ms before the capture and572.1 ms
near the later arrival were observed outside its timed window; that work
remains under WF-024. The captured journey does not accept all road widths,
private access, traffic density, bridges, human drivers, multiplayer interaction,
current imagery, physical phones or thermal soak. Preserve the checks and replay
other constrained streets as the city map and authored packages evolve.
