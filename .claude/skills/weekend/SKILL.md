---
name: weekend
description: Use when rotating the app to a new Grand Prix weekend (dormant between seasons; next use is the 2027 opener) — updating Free Practice, Grand Prix mode and the Season Map to the next round on the F1 calendar (e.g. "update to round 10", "switch to Hungary", "new GP weekend").
---

# Grand Prix Weekend Rotation

> **DORMANT until the 2027 season.** Since 1.4.0 `CURRENT_ROUND` is `null` and the app features the track of the day (`lib/trackOfTheDay.ts`; see "Season state" in `CLAUDE.md`). 1.4.0 also removed `currentGrandPrix.ts`, `CURRENT_GRAND_PRIX` and the Weekend Briefing (`GrandPrixInfo.tsx`; `/grand-prix` redirects to `/map`), and set `LOCK_MENU_TO_CURRENT_GP = false`. Steps below that name those are 1.3.x history: when 2027 starts, set `CURRENT_SEASON`, replace the calendar rows, set `CURRENT_ROUND`, and read `featuredWeekend()` where the steps say `CURRENT_GRAND_PRIX`. Openness now only checks that a row has a `weekend`.

Re-themes the app to the week's F1 circuit: Free Practice card, Grand Prix mode, and the `/grand-prix` Weekend Briefing all derive from `CURRENT_GRAND_PRIX`, which is the season calendar's entry for `CURRENT_ROUND`. Rotating also opens the new round's pin on the Season Map (`/map`). Follow the steps **in order** — asset decisions and the new-vs-existing-circuit check gate everything downstream.

**Templates (trust these over any docs):** the two most recent rotation commits.
- Existing circuit: `d17e8a0` (Round 9 / Silverstone)
- New circuit: `4d7d282` (Round 12 / Zandvoort) — complete worked example incl. menu art, **except** its live-map changes (`circuitPaths.ts`, `circuitPathData.json`, `script/extractCircuitCenterline.ts`): skip those. The in-race live map was dropped in `d707166`; only the dev page `/dev/circuit-maps` still draws it, and a circuit without a centerline gets a fallback oval there.
- `SESSION_NOTES.md` is STALE (describes the old Round-5 setup with config inline in Game.tsx). Ignore it.
- Setup-card specifics (what the cards read from the rotation, art rules, QA list): `setup_cards.md` at the repo root.
- **Since the Season Map (Oct 2026) the rotation commits above predate the calendar:** they rewrote a literal `currentGrandPrix.ts`. Now that file only derives `CURRENT_GRAND_PRIX`; the round's settings go in `seasonCalendar.ts` and its art in `grandPrixWeekends.ts` (Step 2). Never turn `currentGrandPrix.ts` back into a literal: the Map, the leaderboard picker and the trophy slots read the calendar.
- **Technical Regulations, Art. 7 (Grand Prix)** in `client/src/pages/Regulations.tsx` is generated from `CURRENT_GRAND_PRIX` (`circuitName`, `round`, `name`, `simLapCount`). It must read correctly for every round — see Step 2 (`circuitName`) and the Step 6 check. Never hard-code a circuit in that article again.

## Step 0 — Gather inputs (before touching code)

1. Round number, circuit, country. If the user only gives a round number, **confirm which circuit it is before starting** — the app's round numbering may not map cleanly to the real calendar, and the circuit choice gates the new-vs-existing path.
2. **Decide the path**: check whether the circuitId already exists in `SIM_LAP_COUNTS` in `client/src/lib/gameLogic.ts` (~line 87; 14 circuits as of Aug 2026).
   - Exists → skip Step 3.
   - New → Step 3 required, and you need 2 extra assets (flag + dark silhouette).
3. **Web-search the real prior-year race + qualifying results.** Full 20-driver classification with times/gaps for BOTH race and quali, plus circuit facts: official race name, first held, track length, laps, lap record (driver/time/year), most wins. **Never invent results** — verify against at least one authoritative source (formula1.com, Wikipedia race report).
4. **Asset intake**: if the user hasn't supplied a detail track map, ask for one. If supplied as `.avif` (or anything non-PNG), convert to `.png` (`sips -s format png in.avif --out out.png`) — WKWebView/iOS safety.

## Step 1 — Assets (`client/src/assets/`)

| Asset | Naming | Rendering rule |
|---|---|---|
| Detail map | `<circuitId>_detail_track.png` | Shown WITHOUT invert on the briefing page → must be a **colored/annotated** sector map (style of `austria_detail_track.png`: sector-coded, corner numbers, OVERTAKE/SPEED-TRAP/STRAIGHT labels) |
| Flag (new circuit only) | `flag_<country>.png` — named by **country**, not circuit (silverstone→`flag_uk.png`, monza→`flag_italy.png`); check `ls client/src/assets/flag_*` first, the country's flag may already exist | Shown as-is |
| Silhouette (new circuit only) | `circuit_<circuitId>.png` (recent convention, e.g. `circuit_austria.png`; older base circuits use `circuit_<id>_black.png` — don't rename those) | Hero cards apply `filter: invert(1)` → must be a **DARK** transparent-background silhouette (renders white on dark UI) |

Getting dark-vs-colored backwards is the classic mistake: `trackImage` (Step 2) = dark silhouette; `detailMapImage` (Step 4) = colored map.

## Step 2 — the season calendar (`client/src/lib/seasonCalendar.ts` + `grandPrixWeekends.ts`)

`CURRENT_GRAND_PRIX` (`currentGrandPrix.ts`) is `weekendForRound(CURRENT_ROUND)`: don't edit that file. Every round already has a row in `SEASON_CALENDAR` (circuitId, `name`, `circuitName`, `country`, lat/lng, map `region`, and `raceDate` for rounds not yet rotated to). To rotate:

1. In `seasonCalendar.ts`, set `CURRENT_ROUND` to the new round (and `CURRENT_SEASON` at a new year — weekend trophies are keyed by season and round). In the round's row, add a `weekend` object (`rainProbability`, `simLapCount`, `gradient`, `bannerTextColor`, `welcomeBlurb`; `mapStageClass` stays unset), check `name` / `circuitName` / `country`, and drop `raceDate` if you like (only unopened pins show it). `npm test` fails if `simLapCount` doesn't match `SIM_LAP_COUNTS`.
2. In `grandPrixWeekends.ts`, import the round's dark silhouette, flag and stripped setup map and add a `WEEKEND_ART[circuitId]` row (`trackImage`, `flagImage`, `setupTrackImage`). Without it `weekendForRound` returns nothing and the app throws at startup ("Round N has no weekend settings or art yet").

The fields:

- `circuitId`, `name` (UPPERCASE circuit), `country` (UPPERCASE): already in the row
- `circuitId` for a new circuit: use the key it already has in `TROPHY_CODES` (`client/src/lib/trophies.ts`; every 2026 venue has a row, e.g. `singapore`, `lasvegas`, `abudhabi`). The Trophy Cabinet tile shows that row's three-letter code, since most names are too long for the tile; a circuitId with no row falls back to the first three letters of `name`.
- `circuitName` — the proper venue name, shown on the GP card and in Regulations Art. 7, where it is used as "at the `circuitName`" ("at the Hungaroring", "at the Madring"). Pick a form that reads naturally after "the" — e.g. `'Circuit de Monaco'`, `'Silverstone Circuit'`, `'Autodromo Nazionale Monza'` — not a bare town name.
- `trackImage` (dark silhouette import), `flagImage`, `setupTrackImage` (in `WEEKEND_ART`)
- `rainProbability` (circuit-realistic, e.g. Silverstone 0.45, Austria 0.35)
- `simLapCount` (real race lap count)
- `gradient` — CSS linear-gradient in the national flag's colors
- `bannerTextColor` — text colour on the Hub's top banner, which sits on `gradient`: `'#1a1a1a'` for light/yellow gradients, `'#ffffff'` for saturated ones (white gets a soft shadow automatically)
- `welcomeBlurb` — one kid-friendly sentence ("We head to …"; no "this week", since a round stays raceable from the Map after its week)

## Step 3 — New circuit ONLY

Skip if the circuit already exists — **`SIM_LAP_COUNTS` in gameLogic.ts is the source of truth** (as of Aug 2026: suzuka, monaco, spa, silverstone, monza, melbourne, china, bahrain, canada, miami, barcelona, austria, hungary, zandvoort). Never re-add an existing one.

- `client/src/lib/gameLogic.ts`: add to `SIM_LAP_COUNTS` (real lap count) and append a `CIRCUITS` entry — mirror the zandvoort entry: `{ id, name: "UPPERCASE", type: "Variables", description: "<venue, town>", mapUrl: "", paths: { s1: "", s2: "", s3: "" } }`.
- `client/src/lib/circuitMenuArt.ts`: import the flag + silhouette and add a `CIRCUIT_MENU_ART[circuitId]` entry. This is the **single source** for setup-menu silhouettes/flags AND the selection gate — Lane Racer and Multiplayer read it, and while `LOCK_MENU_TO_CURRENT_GP` is true their TRACK row shows only the current GP, so a missing entry means it shows nothing. (The old per-page `FLAG_IMAGES`/`CIRCUIT_MAP_IMAGES` maps in LaneRacer.tsx are gone — don't add them back.)
- `client/src/lib/trophies.ts`: if `TROPHY_CODES` has no row for the circuitId, add one: the code F1 shows beside a driver from the host country (GBR, NED, SGP), or a city code when that country already has a row (MIA and LVG beside USA, BAR beside ESP). `npm test` checks that every code is three capitals and none repeats.

## Step 4 — `client/src/lib/grandPrixHistory.ts`

Import the detail map, add a `GP_HISTORY[circuitId]` entry (keyed by circuitId, read by `GrandPrixInfo.tsx`):

- `officialName` — current-year official title (e.g. `'FORMULA 1 BRITISH GRAND PRIX 2026'`)
- `firstHeld`, `trackLength` (e.g. `'5.891 km'`), `laps`, `lapRecord: { driver, time, year }`, `mostWins: { driver, count }`
- `summary` — ~4 sentences of circuit history/character, kid-friendly
- `detailMapImage` — the colored map import
- `lastYear: { season: <prior year>, race: [...], quali: [...] }` — the verified results from Step 0. **Every entry needs all three fields `{ name, team, time }`** (the `Driver` type makes `team` required — omitting it fails `npm run check`). Race: 20 entries, winner gets full time (`'1:37:15.735'`), rest get gaps (`'+6.812'`), laps down (`'+1 lap'`), `'DNF'`/`'DNS'`. Quali: 20 entries with Q-times.

## Step 5 — Version bump (patch)

e.g. 1.3.8 → 1.3.9: run `npm run version:bump 1.3.9`. It rewrites `package.json`, `package-lock.json`, `capacitor.config.ts` and **both** `MARKETING_VERSION` entries in `ios/App/App.xcodeproj/project.pbxproj`, and sets both `CURRENT_PROJECT_VERSION` build numbers to the higher of the two plus one. Don't edit those files by hand; the Garage footer shows the version from `package.json`.

## Step 6 — Verify Web

1. `npm run check` and `npm test`
2. `npm run build`
3. Browser on :8081 (launch.json server `dev`): Welcome page Free Practice card (flag, silhouette renders white, blurb), Grand Prix hero, `/grand-prix` briefing (facts, colored map NOT inverted, last-year race + quali tables), and — new circuit only — the Lane Racer/Multiplayer setup card hero (silhouette + flag from circuitMenuArt; the TRACK row is hidden while the picker is locked to the current GP).
4. **Regulations Art. 7** — open `/regulations`, expand "Art. 7 — Grand Prix", and read the description and the Race Day bullet aloud: "A full race weekend at the <circuitName> (Round <n>, <Name> Grand Prix)…" and "<simLapCount> laps at the <circuitName>". Both come from the config, so a wrong value here means Step 2 is wrong. If the sentence reads badly with the new `circuitName`, fix the name in the config, not the article.

## Step 7 — Deploy iOS

Always prefix cap commands with the locale vars:

```bash
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 npx cap sync ios
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 npx cap run ios --target=A1301ED4-C124-4695-9A60-D05ACF4B4604   # iPhone 17 sim
```

## Step 8 — Commit (NO push)

Commit to `main`, message style of `d17e8a0`: title `Update Free Practice and Grand Prix to Round N / <Circuit>` + bullet body listing each file change and the version bump. **Never `git push` — the user pushes themselves.** Vercel auto-deploys from `main`.

## Common mistakes

| Mistake | Fix |
|---|---|
| Inventing last-year results | Web-search and verify both race AND quali, all 20 drivers |
| Colored image as `trackImage` (or dark as `detailMapImage`) | Silhouette = dark (gets inverted); detail map = colored (no invert) |
| Re-adding an existing circuit to gameLogic/circuitMenuArt | Check `SIM_LAP_COUNTS` first; existing circuits need only Steps 1–2, 4–8 |
| Skipping circuitMenuArt.ts for a new circuit | The GP-locked Lane Racer/Multiplayer TRACK row renders nothing without a `CIRCUIT_MENU_ART` entry |
| Building a live-map centerline for a new circuit | Skip it: no race screen draws the live map any more (see Templates) |
| Bumping only one `MARKETING_VERSION` | The pbxproj has TWO (Debug + Release) |
| Shipping an `.avif` asset | Convert to `.png` for iOS/WKWebView |
| Pushing to remote | Commit only; the user runs `git push` |
| Following `SESSION_NOTES.md` | Stale — use the latest rotation commit as template |
