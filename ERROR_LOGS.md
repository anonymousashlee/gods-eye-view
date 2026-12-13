# Test run error log — 2026-12-13 (actual failures, root cause, fix)

Captured by running the project's own suite: `node scripts/run-unit-tests.mjs`
(17,447 tests). Everything below is a real observed failure; the `console.*`
inventory further down this file is a static source inventory, not run output.

## Environment requirement (root cause of 46 failures)

`package.json` engines require `>=24.14.0 <25 || >=26 <27`. The default `node`
on PATH is **v22.23.5 (unsupported)**; allocation budgets in
`scripts/run-unit-tests.mjs` are calibrated on Node 24/26 only
(`isCalibratedAllocationRuntime`). Supported binaries on this machine:

- `/Users/ashleesharma/.local/node/node-v24.22.3-darwin-arm64/bin/node` (v24.22.3)
- `/Users/ashleesharma/tools/node-v26.13.1-darwin-arm64/bin/node` (v26.13.1)

## Error 1 — 46 failures under unsupported Node 22 (environmental, no code change)

Node 22 run (`/tmp/gods_test_out.txt`): `# tests 17447, # pass 17392, # fail 4,
# cancelled 42, # skipped 9` → 4 + 42 = **46**.

Breakdown of the 46 `not ok` entries:

| failureType | count | error |
|---|---|---|
| `cancelledByParent` | 42 | `Promise resolution is still pending but the event loop has already resolved` |
| `testCodeFailure` | 4 | `AssertionError` (all in `src/data/windDecoder.test.mjs`, lines 291, 330, 358, 603 — worker decode tests) |

By file (6 files, sums to 46):

| file | failures |
|---|---|
| `src/data/cctvVegvesen.test.mjs` | 19 |
| `src/tooling/osmFeaturesRoute.test.mjs` | 8 |
| `server/providers/news/keyed.test.mjs` | 8 |
| `src/tooling/buildRailPathsCli.test.mjs` | 6 |
| `src/data/windDecoder.test.mjs` | 4 |
| `src/tools/places.test.mjs` | 1 |

**Root cause:** wrong Node major — the suite runs only on supported runtimes.
**Fix:** run with the Node 24 binary. Under Node 24 all six files pass and the
windDecoder worker assertions pass; no source change was needed for these 46.

## Error 2 — 1 genuine test failure, fixed (panel contract fixture)

`src/data/layerPanelContract.test.mjs` → *"every registered layer keeps the
layer panel interface"* (pre-fix Node 24 run: `tests 17447, pass 17437, fail 1`).

**Root cause:** the `offlineFetch` test double returned a bare `[]` for
`/api/flights`, `/api/military` and `/api/gnss-integrity`. That shape is
malformed to the OpenSky parser (expects `states`), the readsb parser (expects
`ac`) and the GNSS proxy (expects `rows`/`ageMs`), so each snapshot was
rejected, entered a retry whose countdown repaints its row every second, and
the row JSON changed between assertions.

**Fix (the only source change):** 9 lines in the fixture return each feed's
own empty payload shape — `/api/flights` → `{states: []}`, `/api/military` →
`{ac: []}`, `/api/gnss-integrity` → `{rows: [], ageMs: 0, fetchedAt: ...}`.

**Verified:** 3/3 sequential single-file runs pass; full Node 24 suite
`tests 17447, pass 17438, fail 0, cancelled 0` (`/tmp/gods_full_dbg.txt`).

## Invalidated runs (do not re-cite as project errors)

- `/tmp/gods_full_final.txt` (`fail 1`: `src/devCctv.test.mjs:90`) — that run
  was SIGTERMed by a 1800 s shell timeout (978 cancelled); the `launch()`
  subprocess was killed, leaving `error.stdout` empty. The file passes
  standalone: `tests 4, pass 4, fail 0`.
- The 8× concurrent stress runs are **not** the project's test condition:
  `scripts/run-unit-tests.mjs:74` uses `--test-concurrency=1` (files run
  sequentially, one process each).
- `[Data] cctv init error: Error: missing key` and `Failed to load local-dams:
  Error: feature.geometry is required.` are intentional logs from **passing**
  tests.

## Build

`npm run build` succeeds (exit 0, chunk-size warning only, ~8 min).

## Final verification (full suite, Node 24, `scripts/run-unit-tests.mjs`)

`tests 17452, pass 17441, fail 2, cancelled 0` (`/tmp/gods_full_v2.txt`).

The 2 reported failures were artifacts of running `npm run build` concurrently
with the suite (CPU contention between two vite builds), **not** real errors —
both pass when run alone with nothing else competing:

- `src/render/cesium/draw.test.mjs` → `pass 156, fail 0` standalone
  (the failing assert took 2297 ms under load vs 1 ms clean)
- `src/tooling/viteBuild.test.mjs` → `pass 9, fail 0` standalone

**Net result: 0 real test errors remaining.** All original errors are fixed or
explained above; the only source change is the `offlineFetch` fixture fix in
`src/data/layerPanelContract.test.mjs`.

---

# Static console.* source inventory (pre-existing)

## src/annotations/drawTool.js
- 511:      console.warn(`[draw] ${actionId} failed`, error);

## src/annotations/drawToolBehaviour.test.mjs
- 885:  const warn = console.warn;
- 887:  console.warn = (...args) => warned.push(args[0]);
- 909:    console.warn = warn;
- 942:  const warn = console.warn;
- 943:  console.warn = () => {};
- 1004:    console.warn = warn;

## src/app/application.js
- 49:        console.error('Application state listener failed');
- 153:        console.error('Application state listener failed');

## src/app/layerPresentation.js
- 53:            console.warn(`[Data] ${id} getRowControls error:`, error);

## src/app/panelRendering.js
- 64:      console.error(

## src/app/panelRendering.test.mjs
- 61:  const original = console.error;
- 62:  console.error = (...args) => logged.push(args.join(' '));
- 76:    console.error = original;
- 101:  const error = console.error;
- 102:  console.error = (...args) => errors.push(args);
- 123:    console.error = error;

## src/app/renderFailureInlineRetry.test.mjs
- 22:  const previousError = console.error;
- 23:  console.error = () => {};
- 76:      console.error = previousError;

## src/app/scene.js
- 208:      console.warn(
- 242:    onError: (message) => console.warn('[MapStack]', message),

## src/app/startupChrome.js
- 71:        console.error('The opening failed', error);
- 102:    console.error('Provider settings initialization failed'),

## src/app/stateChannel.js
- 49:      console.error('Product state listener failed');

## src/app/stateChannel.test.mjs
- 74:  const original = console.error;
- 75:  console.error = (message) => errors.push(message);
- 86:    console.error = original;

## src/app/tools.js
- 201:      if (!signal?.aborted) console.warn('[Library] start failed:', error);

## src/cockpitCloudEffects.js
- 329:      console.warn('[Cockpit clouds] Renderer unavailable:', error);

## src/cockpitSubjectProviders.js
- 237:  { warn = (message) => console.warn(message) } = {},
- 622:  warn = (message, error) => console.warn(message, error),

## src/data/aircraftModelLayer.js
- 786:      console.warn(
- 1053:          console.warn(`[${logLabel}] fleet model write failed`, error);
- 1061:        console.warn(`[${logLabel}] fleet pace failed`, error);
- 1152:      console.warn(

## src/data/aircraftModelLayer.test.mjs
- 269:  const realWarn = console.warn;
- 270:  console.warn = () => {};
- 275:    console.warn = realWarn;

## src/data/aisLiveVessels.test.mjs
- 599:  const priorWarn = console.warn;
- 610:  console.warn = () => {};
- 624:    console.warn = priorWarn;
- 1479:  const priorWarn = console.warn;
- 1490:  console.warn = () => {};
- 1500:    console.warn = priorWarn;

## src/data/bhoteKoshiEmbeddedMedia.test.mjs
- 19:const consoleError = console.error;
- 20:console.error = (error, ...rest) => {

## src/data/bhoteKoshiEvent.js
- 1240:    console.warn('[Data:BhoteKoshi] Event imagery unavailable:', error);
- 1255:      console.warn(
- 2581:            console.warn(
- 3064:      console.warn('[Bhote Koshi] Scene playback failed:', error);
- 3169:      console.warn('[Bhote Koshi] Scene clock seek failed:', error);
- 3733:        console.warn(
- 3949:        console.warn(

## src/data/bhoteKoshiEvent.test.mjs
- 1605:    const originalWarn = console.warn;
- 1608:      console.warn = (...args) => warnings.push(args);
- 1613:      console.warn = originalWarn;

## src/data/bhoteKoshiLocator.js
- 1127:        console.warn('[Data:BhoteKoshiLocator] Nepal boundary unavailable');
- 1139:      console.warn(

## src/data/bhoteKoshiLocator.test.mjs
- 917:  const originalWarn = console.warn;
- 918:  console.warn = () => {};
- 938:    console.warn = originalWarn;

## src/data/focusDeemphasis.js
- 271:        console.warn('[focus] appear listener error:', e);

## src/data/iconAtlas.js
- 152:      console.warn(
- 168:      console.warn(

## src/data/inputOwnership.js
- 88:    console.error('Pointer owner failed to let go', error);

## src/data/lifecycle.js
- 56:    console.warn(
- 272:      console.warn(`[Data] ${entry.module.id} getStats error:`, error);
- 401:      console.warn(`[Data] ${layerId} refresh error:`, failure);
- 710:      console.warn(
- 859:          console.warn(
- 870:            console.warn(
- 930:        console.warn(`[Data] ${layerId} disable error:`, e);
- 964:            console.warn(
- 971:          console.warn(
- 992:          console.warn(
- 1032:          console.warn(
- 1040:        console.warn(`[Data] ${layerId} ${phase} error:`, error);
- 1984:      console.warn(`[Data] ${layerId} setParams error:`, error);
- 2025:      console.warn(
- 2249:      console.warn(`[Data] ${layerId} getParams error:`, error);
- 2290:        console.warn('[Data] before-destroy listener error:', error);
- 2302:        console.warn(`[Data] ${layerId} disable error:`, e);
- 2320:        console.warn(`[Data] ${layerId} destroy error:`, e);
- 2435:        console.warn('[Data] listener error:', error);
- 2445:        console.warn('[Data] visibility request listener error:', error);
- 2473:        console.warn('[Data] visibility guard error:', error);
- 2515:        console.warn('[Data] activity listener error:', error);

## src/data/localGeojsonCore.js
- 1109:              console.error(`Failed to load ${id}:`, e);

## src/data/managerPanel.test.mjs
- 261:  const originalWarn = console.warn;
- 262:  console.warn = () => {};
- 331:    console.warn = originalWarn;
- 416:  const warn = console.warn;
- 417:  console.warn = () => {};
- 444:    console.warn = warn;

## src/data/neighborhoodPolygons.js
- 139:    console.warn(

## src/data/satelliteClass.test.mjs
- 219:  const warn = console.warn;
- 220:  console.warn = () => {};
- 248:    console.warn = warn;
- 259:  const warn = console.warn;
- 260:  console.warn = () => {};
- 287:    console.warn = warn;
- 298:  const warn = console.warn;
- 299:  console.warn = () => {};
- 314:    console.warn = warn;
- 326:  const warn = console.warn;
- 328:  console.warn = () => {};
- 351:    console.warn = warn;
- 364:  const warn = console.warn;
- 366:  console.warn = () => {};
- 393:    console.warn = warn;
- 420:  const warn = console.warn;
- 422:  console.warn = () => {};
- 502:    console.warn = warn;

## src/data/trackedModelForm.test.mjs
- 346:    const realWarn = console.warn;
- 350:    console.warn = (...args) => warnings.push(args.join(' '));
- 438:      console.warn = realWarn;

## src/data/trafficTiming.test.mjs
- 138:  const originalWarn = console.warn;
- 205:    console.warn = () => {};
- 371:    console.warn = originalWarn;

## src/director/clock.js
- 131:        console.warn('[Scenes] Scene clock listener failed:', error);
- 164:        console.warn('[Scenes] Scene clock listener failed:', error);

## src/director/clock.test.mjs
- 180:  const origWarn = console.warn;
- 181:  console.warn = (...args) => warnings.push(args);
- 200:    console.warn = origWarn;

## src/director/interactions/interactions.test.mjs
- 186:  const origWarn = console.warn;
- 187:  console.warn = (...args) => warnings.push(args);
- 232:    console.warn = origWarn;
- 238:  const origWarn = console.warn;
- 239:  console.warn = (...args) => warnings.push(args);
- 263:    console.warn = origWarn;

## src/director/interactions/session.js
- 13:      console.warn('[Scenes] Interaction session observer failed:', error);

## src/director/playback.js
- 108:          console.warn('[Scenes] Scene release failed:', error);

## src/director/playback.test.mjs
- 204:  const origWarn = console.warn;
- 205:  console.warn = (...args) => warnings.push(args);
- 223:    console.warn = origWarn;
- 245:  const origWarn = console.warn;
- 246:  console.warn = () => {};
- 261:    console.warn = origWarn;

## src/firstRunExperience.js
- 471:      console.warn('[First run] Mission launch failed:', error);

## src/geminiServer.test.mjs
- 549:  const originalWarn = console.warn;
- 550:  console.warn = (...args) => logs.push(args.join(' '));
- 552:    console.warn = originalWarn;

## src/hud.js
- 979:      console.warn('[HUD] summary context unavailable:', error);
- 1062:        console.warn('[HUD] AI summary unavailable:', error);

## src/i18n/i18n.test.mjs
- 296:  const error = console.error;
- 297:  console.error = () => {};
- 306:    console.error = error;

## src/i18n/index.js
- 92:      console.error('[i18n] locale listener failed', error);
- 157:  console.warn(

## src/input/dispatcher.js
- 300:        console.error('Pointer input handler failed', error);
- 358:            console.error('Pointer input handler failed', error);

## src/input/dispatcher.test.mjs
- 478:  const warn = console.warn;
- 479:  console.warn = () => {};
- 500:    console.warn = warn;
- 613:  const error = console.error;
- 614:  console.error = () => {};
- 615:  t.after(() => (console.error = error));

## src/layers/airQuality/index.js
- 118:        console.warn('[Data:AirQuality] Refresh failed:', _lastError);

## src/layers/awareness/dependencies.js
- 144:        console.warn('[Global Context] dependency enable failed', error),

## src/layers/bikeshare/ingestion.js
- 192:            console.warn(

## src/layers/bikeshare/rendering.js
- 244:          console.warn(

## src/layers/bikeshare/viewport.js
- 203:      console.warn(`[Data:Bikeshare] ${cityId} activate error:`, error);

## src/layers/cctv/geometryQueue.js
- 225:          console.warn(

## src/layers/cctv/ground.js
- 187:      console.warn(

## src/layers/cctv/presentation.js
- 354:        console.warn('[Data:CCTV] listener error:', error);

## src/layers/directions/index.js
- 1465:      console.warn('[Data:Directions] fly refused:', result?.error || result);

## src/layers/droneAirspace/index.js
- 301:        console.warn('[Data:DroneAirspace] Fetch error:', e);

## src/layers/earthquakes/index.js
- 571:        console.warn('[Data:Earthquakes] Fetch error:', e);

## src/layers/firms/ingestion.js
- 86:      console.warn(`[Data:${id}] FIRMS live load failed:`, error);

## src/layers/flights/ingestion.js
- 128:      console.warn('[Data:Flights] Fetch error:', e);

## src/layers/flights/liveHandover.test.mjs
- 183:  const warn = console.warn;
- 184:  console.warn = () => {};
- 188:    console.warn = warn;

## src/layers/ghostMaps/index.js
- 547:          console.warn(`[Data:GhostMaps] ${product.id}:`, error);
- 817:        console.warn('[Data:GhostMaps] catalog error:', error);

## src/layers/gnss/index.js
- 326:        console.warn('[Data:GNSS] Fetch error:', e);

## src/layers/launches/controls.js
- 25:        console.warn(

## src/layers/launches/ingestion.js
- 95:          console.warn(
- 288:        console.warn('[Data:RocketLaunches] Fetch error:', error);

## src/layers/launches/labelClick.test.mjs
- 154:  const warn = console.warn;
- 155:  console.warn = noop;
- 157:    console.warn = warn;

## src/layers/launches/lifecycle.js
- 188:        console.warn('[Data:RocketLaunches] globe pick listener failed', error);
- 311:          console.warn('[Missions] enable rollback failed:', cleanupError);

## src/layers/launches/satelliteIntents.js
- 92:        console.warn(

## src/layers/launches/satelliteIntents.test.mjs
- 157:  const warn = console.warn;
- 159:  console.warn = (...args) => warnings.push(args);
- 163:    console.warn = warn;

## src/layers/military/ingestion.js
- 117:      console.warn('[Data:Military] Fetch error:', e);

## src/layers/military/liveHandover.test.mjs
- 163:  const warn = console.warn;
- 164:  console.warn = () => {};
- 168:    console.warn = warn;

## src/layers/perimeters/index.js
- 804:        console.warn('[Data:FirePerimeters] Fetch error:', e);

## src/layers/rail/ingestion.js
- 196:          console.warn(
- 402:      console.warn(
- 491:          console.warn(
- 508:        console.warn(

## src/layers/rail/routeDisplay.js
- 543:      console.warn('[Data:Rail] stops unavailable:', error?.message || error);

## src/layers/rail/schedules.js
- 242:          console.warn(
- 303:        console.warn(

## src/layers/rail/schedules.test.mjs
- 567:  const warn = console.warn;
- 568:  console.warn = () => {};
- 584:    console.warn = warn;
- 597:  const warn = console.warn;
- 598:  console.warn = () => {};
- 621:    console.warn = warn;

## src/layers/rail/viewport.js
- 108:        console.warn(

## src/layers/recentImagery/index.js
- 378:        console.warn('[Data:RecentImagery] listener failed:', error);
- 398:      console.warn('[Data:RecentImagery] publish failed:', error);
- 438:        console.warn('[Data:RecentImagery] comparison release failed:', error);
- 524:      console.warn('[Data:RecentImagery] comparison release failed:', error);

## src/layers/recentImagery/thumbnails.js
- 59:        console.warn('[Data:RecentImagery] thumbnail listener failed:', error);

## src/layers/satellites/catalog.js
- 87:        console.warn(
- 164:        console.warn(
- 193:      console.warn('[Data:Satellites] Dense catalog load failed:', e);

## src/layers/satellites/cockpitSubject.test.mjs
- 237:  console.warn = noop;

## src/layers/satellites/controls.js
- 114:      console.warn('[Data:Satellites] row-controls listener failed:', error);

## src/layers/satellites/ingestion.js
- 42:            console.warn('[Data:Satellites] UCS pack unavailable:', error);
- 53:            console.warn(
- 123:      console.warn(`[Data:Satellites] SATCAT ${satcatState}: classes may lag`);
- 244:          console.warn(
- 259:          console.warn(
- 414:        console.warn('[Data:Satellites] Fetch error:', e);

## src/layers/satellites/stationModel.js
- 332:      console.warn(

## src/layers/shipwrecks/index.js
- 444:        console.warn('[Data:Shipwrecks] Fetch error:', error);

## src/layers/streetLevel/index.js
- 105:          console.warn('[Data:StreetLevel] listener error:', error);

## src/layers/submarineCables/ingestion.js
- 64:        console.warn(

## src/layers/traffic/flow.js
- 97:          console.warn(
- 184:        console.warn(

## src/layers/traffic/ingestion.js
- 618:      console.warn('[Data:Traffic] Fetch error:', e);

## src/layers/transit/ingestion.js
- 318:            console.warn(
- 415:      console.warn(
- 498:        console.warn(

## src/layers/vessels/clockFollow.test.mjs
- 246:  const warn = console.warn;
- 247:  console.warn = () => {};
- 251:    console.warn = warn;

## src/layers/vessels/ingestion.js
- 206:        console.warn('[Data:ais-live-vessels]', feed.error, error);

## src/layers/vessels/selection.js
- 196:      console.warn('[Data:ais-live-vessels] context register failed', error);
- 213:      console.warn('[Data:ais-live-vessels] context clear failed', error);

## src/layers/weather/index.js
- 155:    console.warn('[weather] source name unavailable:', cause);

## src/layers/wildlifeSightings/lifecycle.js
- 810:        console.warn('[Data:WildlifeSightings] Update failed:', state.error);

## src/layers/wind/rendering.js
- 687:        console.warn('[Data:Wind] frame failed:', error?.message || error);

## src/library/controller.js
- 117:        console.warn('[Library] listener error:', error);
- 139:              console.warn(`[Library] ${entry.id} zoom failed:`, error),
- 145:        console.warn(`[Library] ${entry.id} remove failed:`, error),
- 182:      console.warn(`[Library] ${entry.id} could not register:`, error);
- 273:          console.warn(`[Library] ${id} could not be removed:`, error),
- 292:          console.warn(`[Library] ${id} restore failed:`, error),

## src/library/layers.js
- 530:      console.warn(`[Library] ${entry.id} outline unavailable:`, error);
- 578:      console.warn(`[Library] ${entry.id} tiles refused:`, error);

## src/main.js
- 15:  console.error("God's Eye View initialization failed:", error);

## src/maps/controller.js
- 200:        console.warn('[MapSourceController] subscriber failed:', error);
- 512:        console.warn('[MapSourceController] fallback recovery failed:', error);

## src/maps/controller.test.mjs
- 751:  const warn = console.warn;
- 753:  console.warn = (...args) => warnings.push(args);
- 757:    console.warn = warn;

## src/maps/globeEngine.js
- 139:    console.warn('[MapStack] photoreal switch failed', error);
- 266:      console.warn(
- 320:      .catch((error) => console.warn('[MapStack] terrain failed', error));

## src/maps/globeEngine.test.mjs
- 155:      const warn = console.warn;
- 156:      console.warn = () => {};
- 164:        console.warn = warn;
- 172:      const warn = console.warn;
- 173:      console.warn = () => {};
- 177:        console.warn = warn;
- 303:  const warn = console.warn;
- 304:  console.warn = () => {};
- 313:    console.warn = warn;
- 362:  const warn = console.warn;
- 363:  console.warn = () => {};
- 367:    console.warn = warn;
- 425:  const warn = console.warn;
- 426:  console.warn = () => {};
- 446:    console.warn = warn;

## src/render/cesium/cameraInput.js
- 32:    console.warn('Camera input holds are unavailable: enableInputs is fixed');

## src/render/cesium/globe.js
- 66:          console.warn(

## src/render/cesium/iconSetPrimitive.js
- 602:    console.warn(
- 770:      console.warn(

## src/render/cesium/input.js
- 491:    report: (error) => console.error('Pointer input failed', error),

## src/render/cesium/mapTerrain.js
- 34:  console.warn(
- 64:    console.warn(

## src/render/cesium/renderFailure.js
- 25:      console.error('[Render] The globe stopped drawing:', error),

## src/render/cesium/starrySky.js
- 206:        console.warn('[sky] star catalogue unavailable', error),
- 219:      .catch((error) => console.warn('[sky] Milky Way unavailable', error));
- 268:          console.warn('[sky] ICRF tables unavailable, using TEME', error);

## src/scenes/director.js
- 349:          console.warn(
- 386:      console.warn(
- 675:      console.warn('[Scenes] Could not capture the thumbnail:', error);
- 1613:        console.warn(
- 1625:          console.warn(
- 1631:        console.warn(
- 2690:        console.warn(
- 2746:          console.warn(
- 2756:        console.warn(

## src/scenes/director.test.mjs
- 2003:  const warn = console.warn;
- 2004:  console.warn = () => {};
- 2012:  } finally { console.warn = warn; await director.destroy(); restore(); }
- 2016:  const warn = console.warn;
- 2017:  console.warn = () => {};
- 2037:  } finally { console.warn = warn; await director.destroy(); restore(); }
- 2208:  const warn = console.warn;
- 2209:  console.warn = () => {};
- 2216:  } finally { console.warn = warn; await director.destroy(); restore(); }
- 2689:  const warn = console.warn;
- 2690:  console.warn = () => {};
- 2725:  } finally { console.warn = warn; restore(); }

## src/sdr/controller.js
- 530:        console.warn('[SDR] State listener failed:', error);
- 620:      console.warn('[SDR] Decoder worker error:', event?.message || event);
- 839:    console.warn(`[SDR] Decoder overload (${reason}); stopping receiver`);
- 1209:      console.warn('[SDR] Connection failed:', error);
- 1313:          console.warn('[SDR] USB close did not settle:', error);
- 1354:      console.warn('[SDR] Acquisition cleanup failed:', error);
- 1467:      console.warn('[SDR] Device close failed:', error);
- 1480:      console.warn('[SDR] USB close did not settle:', error);
- 1570:        console.warn('[SDR] Sample read failed:', error);
- 1644:      console.warn('[SDR] Mode switch failed:', error);
- 1685:      console.warn('[SDR] Gain change failed:', error);
- 1893:      console.warn('[SDR] Receiver location failed:', error);

## src/sharelink.js
- 400:      console.warn('[ShareLink] library restore failed:', error);

## src/sources/railService.js
- 268:      console.warn(`[rail] ${feedId}: schedule pack probe failed`, error);
- 437:      console.warn(
- 468:        console.warn(
- 519:        console.warn(
- 703:      console.warn(`[rail-proxy] ${feed.id} ${label} refused: ${detail}`);
- 717:      console.warn(`[rail-proxy] ${feed.id} ${label} unreadable: ${detail}`);
- 849:        console.warn(

## src/sources/transitService.js
- 351:        console.warn(

## src/stories/boot.js
- 108:      console.warn('Stories could not load', error);

## src/stories/gevPlayer.js
- 20:      console.warn('Stories: the scene did not finish tearing down; going on');

## src/stories/gevPlayer.test.mjs
- 291:  const warn = console.warn;
- 292:  console.warn = () => {};
- 306:    console.warn = warn;

## src/stories/thumbs.js
- 127:    console.warn('Stories: no card image for this story', error);

## src/time/snapshotTimeline.js
- 131:      console.error(`Snapshot coverage failed: ${id}`, error);
- 245:          console.warn(`Snapshot at ${atMs} failed: ${id}`, error);
- 439:          console.warn(`Live snapshot failed: ${id}`, error);

## src/time/worldClock.js
- 168:      console.error(`World time coverage failed: ${source.id}`, error);
- 215:        console.error('World clock listener failed', error);

## src/tooling/railCatalogPacks.test.mjs
- 166:  const warn = console.warn;
- 167:  console.warn = () => {};
- 169:    console.warn = warn;

## src/tooling/railService.test.mjs
- 229:  const warn = console.warn;
- 230:  console.warn = () => {};
- 232:    console.warn = warn;
- 468:  const warn = console.warn;
- 469:  console.warn = () => {};
- 471:    console.warn = warn;
- 543:  const warn = console.warn;
- 544:  console.warn = () => {};
- 546:    console.warn = warn;
- 560:  const warn = console.warn;
- 561:  console.warn = (...args) => warnings.push(args.join(' '));
- 563:    console.warn = warn;
- 653:  const warn = console.warn;
- 654:  console.warn = () => {};
- 656:    console.warn = warn;
- 692:  const warn = console.warn;
- 693:  console.warn = () => {};
- 695:    console.warn = warn;
- 833:  const warn = console.warn;
- 834:  console.warn = () => {};
- 836:    console.warn = warn;

## src/tooling/railServiceFaults.test.mjs
- 19:  const warn = console.warn;
- 20:  console.warn = () => {};
- 22:    console.warn = warn;

## src/tooling/railServicePacks.test.mjs
- 26:  const warn = console.warn;
- 27:  console.warn = () => {};
- 29:    console.warn = warn;

## src/ui/contextActions.js
- 21:        console.warn('[Context] user-facing transition failed', error);
- 247:      console.warn('[Data] clear selected layers failed', error);

## src/ui/contextSubscriptions.js
- 58:          console.warn(`[Context] ${change.layerId} isolation failed`, error);
- 65:            console.warn(

## src/ui/contextTransactions.js
- 56:      console.warn(`[Context] ${mode} isolation failed`, error);
- 124:        console.warn(

## src/ui/layerPanel.js
- 583:      console.warn(`[Data] ${id} toggle error:`, error);

## src/ui/libraryBrowser.js
- 338:        console.warn(`[Library] ${id} failed:`, error),
- 343:        console.warn(`[Library] ${id} failed:`, error),
- 351:        console.warn(`[Library] ${id} zoom failed:`, error),
- 369:        .catch((error) => console.warn('[Library] reset failed:', error))

## src/ui/locationNavigation.js
- 142:      onError: (error) => console.error('[Search] Geocoding failed:', error),

## src/voice/realtimeConnection.js
- 109:        console.warn(

## src/voice/realtimeCost.js
- 243:      console.warn(
- 271:    console.warn(

## src/voice/realtimeDiagnostics.js
- 184:    console.error('[GEV Realtime]', record);

## src/voice/realtimeTurns.js
- 283:        console.warn('[GEV Realtime] Skipped overlapping response.create');
- 297:        console.warn(

## src/voice/realtimeViewport.js
- 45:      console.warn('[GEV Voice] Skipped black Cesium viewport capture');
- 53:      console.warn('[GEV Voice] Skipped oversized viewport capture', {

## server/mcp/stdio.js
- 98:    console.error(
- 103:    const panelKey = sharedPanelKey({ log: (line) => console.error(line) });
- 107:      log: (line) => console.error(`<- ${line}`),
- 110:    console.error(error.message);

## server/providers/acartia.js
- 39:  warn = (...args) => console.warn(...args),

## server/providers/aircraft/adsb-lol.js
- 148:            console.warn(
- 189:        console.error('[adsb.lol Proxy]', e.message);

## server/providers/aircraft/enrichment.js
- 146:        console.error('[adsbdb-proxy] request failed');

## server/providers/aircraft/opensky.js
- 106:      console.warn(
- 197:      console.warn(
- 261:          console.warn('[OpenSky] OAuth client_credentials failed:', detail);
- 282:        console.warn(
- 313:    console.warn(
- 433:      console.warn('[adsb.lol Flights Fallback]', error?.message || error);
- 612:                console.warn(
- 790:        console.error('[OpenSky Proxy]', e.message);

## server/providers/cctv/catalog.js
- 239:    console.warn(
- 311:          console.warn(
- 410:      console.warn(
- 422:      console.warn(

## server/providers/cctv/lithuania.js
- 123:    console.warn(

## server/providers/cctv/ottawa.js
- 103:      console.warn(
- 115:      console.warn('[CCTV] Ottawa camera download failed:', resp.status);
- 179:    console.warn(

## server/providers/cctv/quebec.js
- 59:    console.warn('[CCTV] Québec camera catalog unavailable:', error?.message);

## server/providers/cctv/sources.js
- 199:      console.warn('[CCTV] Austin source download failed:', resp.status);
- 276:    console.warn(
- 320:      console.warn(
- 429:      console.warn('[CCTV] TfL JamCam download failed:', resp.status);
- 490:    console.warn('[CCTV] TfL JamCam download error:', error?.message || error);
- 602:      console.warn(
- 622:      console.warn(
- 701:    console.warn(
- 747:      console.warn(
- 753:      console.warn('[CCTV] Fintraffic station download failed:', resp.status);
- 834:    console.warn(
- 894:      console.warn('[CCTV] DriveBC camera download failed:', resp.status);
- 967:    console.warn(
- 1100:      console.warn(
- 1147:      console.warn('[CCTV] Tallinn source file missing:', resolved);
- 1153:    console.warn(
- 1316:      console.warn('[CCTV] Tarktee DATEX parse empty:', {
- 1373:    console.warn(
- 1399:      console.warn('[CCTV] Warendorf source file missing:', resolved);
- 1405:    console.warn(
- 1528:      console.warn('[CCTV] NSW camera download failed:', resp.status);
- 1546:    console.warn('[CCTV] NSW camera download error:', error?.message || error);
- 1707:      console.warn(
- 1713:      console.warn('[CCTV] Calgary camera download failed:', resp.status);
- 1740:    console.warn(
- 1933:      console.warn(
- 1939:      console.warn('[CCTV] Catalonia camera download failed:', resp.status);
- 1995:    console.warn(
- 2136:      console.warn(
- 2142:      console.warn('[CCTV] Iceland camera download failed:', resp.status);
- 2163:    console.warn(
- 2347:      console.warn('[CCTV] HK catalog redirected; redirects are not followed');
- 2351:      console.warn('[CCTV] HK camera download failed:', resp.status);
- 2359:        console.warn('[CCTV] HK catalog body exceeded byte ceiling');
- 2385:    console.warn('[CCTV] HK camera download error:', error?.message || error);
- 2398:      console.warn('[CCTV] DelDOT source download failed:', resp.status);
- 2486:    console.warn(
- 2556:      console.warn(
- 2562:      console.warn('[CCTV] King County camera download failed:', resp.status);
- 2651:    console.warn(
- 2732:      console.warn(
- 2738:      console.warn('[CCTV] WSDOT camera download failed:', resp.status);
- 2805:    console.warn(
- 2924:      console.warn(
- 2930:      console.warn('[CCTV] Vegvesen camera download failed:', resp.status);
- 2964:    console.warn(
- 3106:        console.warn(
- 3166:          console.warn(
- 3249:        console.warn(
- 3399:      console.warn('[CCTV] NYC catalog redirected; redirects are not followed');
- 3403:      console.warn('[CCTV] NYC camera download failed:', resp.status);
- 3428:    console.warn('[CCTV] NYC camera download error:', error?.message || error);
- 3559:      console.warn(
- 3565:      console.warn('[CCTV] Toronto camera download failed:', resp.status);
- 3594:    console.warn(
- 3718:        console.warn(
- 3733:        console.warn(
- 3748:        console.warn(
- 3755:        console.warn('[CCTV] Florida camera download failed:', resp.status);
- 3763:        console.warn(
- 3794:    console.warn(
- 3895:      console.warn('[CCTV] A22 catalog redirected; redirects are not followed');
- 3899:      console.warn('[CCTV] A22 camera download failed:', resp.status);
- 3917:    console.warn('[CCTV] A22 camera download error:', error?.message || error);
- 4039:      console.warn(
- 4045:      console.warn('[CCTV] Houston camera download failed:', resp.status);
- 4073:    console.warn(
- 4087:    if (!fs.existsSync(resolved)) { console.warn('[CCTV] Gujarat source file missing:', resolved); return []; }
- 4090:  } catch (e) { console.warn('[CCTV] Gujarat source file read error:', e?.message || e); return []; }
- 4126:    if (!fs.existsSync(resolved)) { console.warn('[CCTV] SUTRA source file missing:', resolved); return []; }
- 4129:  } catch (e) { console.warn('[CCTV] SUTRA source file read error:', e?.message || e); return []; }

## server/providers/cctv/taiwan.js
- 418:      console.warn(
- 431:      console.warn(
- 440:      console.warn(

## server/providers/cctv/worldCameras.js
- 78:    console.warn('[CCTV] World camera catalog unavailable:', error?.message);

## server/providers/cctv.js
- 629:            console.warn('[CCTV Proxy] media fetch failed');
- 841:        console.error('[CCTV Proxy]', error?.message || String(error));

## server/providers/firms.js
- 124:  { fetchImpl = fetch, fetchIpv4Impl = fetchIpv4, warn = console.warn } = {},
- 214:      console.warn('[firms-proxy] cache write failed:', err?.message || err);
- 258:        console.warn(
- 324:          console.warn(
- 413:              console.warn(
- 434:        console.warn('[firms-proxy] error:', err?.message || err);

## server/providers/gbfs.js
- 273:            console.warn('[GBFS Proxy] Redirect refused', error.redirectHost);
- 288:        console.error('[GBFS Proxy]', error?.message || String(error));

## server/providers/ghostMaps.js
- 56:  warn = (...args) => console.warn(...args),

## server/providers/gnssIntegrity.js
- 59:  warn = (...args) => console.warn(...args),

## server/providers/inaturalist/client.js
- 77:  warn = (...args) => console.warn(...args),

## server/providers/inaturalist/observations.js
- 80:  warn = (...args) => console.warn(...args),

## server/providers/mapillary/tiles.js
- 94:    console.warn('[Mapillary Proxy] tile trim failed:', error?.message);

## server/providers/military-installations/cache.js
- 149:    console.warn(

## server/providers/news/keyed.js
- 282:  log = (message) => console.warn(message),

## server/providers/news.js
- 94:  log = (message) => console.warn(message),

## server/providers/openai/debug-log.js
- 152:      if (!callerFault) console.warn('[realtime-debug-log] append failed');

## server/providers/openai/hud-summary.js
- 147:      console.warn(`[hud-summary] upstream HTTP ${response.status}`);
- 158:    console.warn('[hud-summary] request failed');

## server/providers/openai/realtime.js
- 363:        console.warn(`[realtime-token] upstream HTTP ${response.status}`);
- 376:      console.warn('[realtime-token] mint failed');

## server/providers/overpass/cache.js
- 72:      console.warn(

## server/providers/overpass/constants.js
- 77:    console.warn(

## server/providers/overpass.js
- 271:        console.error('[Overpass Proxy] request failed');

## server/providers/places/routes.js
- 400:      console.error('[Route Proxy]', e?.message || e);

## server/providers/rail.js
- 252:      console.warn('[rail] provider close failed', error);
- 272:        console.warn('[rail] request failed', error);

## server/providers/regional/nominatimGate.js
- 268:    console.warn(

## server/providers/shipwrecks.js
- 124:        console.warn(

## server/providers/space/celestrak.js
- 117:        console.warn('[celestrak-proxy] cache write failed');
- 224:                console.warn(
- 241:        console.error('[celestrak-proxy] request failed');

## server/providers/space/issTelemetry.js
- 371:    console.warn(

## server/providers/space/launch-library.js
- 61:      console.warn('[launch-library-proxy] cache write failed');
- 156:          console.warn(

## server/providers/terrain.js
- 202:        console.warn('[terrain-heights-proxy] cache write failed');
- 336:          console.warn(
- 354:        console.error('[terrain-heights-proxy] request failed');

## server/providers/traffic.js
- 99:      console.warn('[tomtom-proxy] budget write failed:', err?.message || err);
- 136:      console.warn(
- 267:                console.warn(
- 284:        console.warn('[tomtom-proxy] error:', err?.message || err);

## server/providers/vessels/ais-live.js
- 201:    console.warn(
- 229:    (message) => console.warn(message),
- 265:    warn: (message) => console.warn(message),
- 341:      console.warn('[AISStream] watchdog tick failed', error?.message || '');
- 392:    console.warn(`[AISStream] Invalid ${key}; using default.`);

## server/standalone/key-setup.js
- 354:              console.warn(
