# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

F1 Math Racer: Grand Prix - A gamified math practice web application for children (ages 6+) with F1 racing theme. Features single-player racing against AI bots, real-time WebSocket multiplayer (1v1 with 4-digit room codes), strategic power-up systems (OVERTAKE & ACTIVE AERO), vehicle customization garage, and educational resources.

## Commands

```bash
# Development
npm run dev              # Start backend server (port 8081)
npm run dev:client       # Start Vite dev server (frontend only, port 5000)
npm run dev:open         # Backend + auto open browser (port 8081)
npm run check            # TypeScript type checking

# Production
npm run build            # Full production build (client + server)
npm run start            # Run production server

# Database
npm run db:push          # Sync Drizzle ORM schema to PostgreSQL (tablesFilter keeps the 3 legacy leaderboard tables out)

# Release
npm run version:bump <x.y.z>   # e.g. 1.3.16: package.json + lockfile, capacitor.config.ts, both Xcode MARKETING_VERSIONs; both build numbers → the higher one + 1
```
The client shows `__APP_VERSION__` (from package.json via Vite `define`) in the Garage footer.

## Dev Workflow

- **At session start:** Run `npm run dev` in the background to start the dev server on port 8081. Keep it running for the entire session.
- **After frontend edits:** The browser auto-opens `http://localhost:8081` via a hook on Edit/Write to `client/` files so the user can visually verify changes.

## Architecture

### Stack
- **Frontend:** React 19 + TypeScript + Vite + Wouter (routing) + Tailwind CSS v4 + Shadcn/ui (55 components)
- **Backend:** Node.js + Express + WebSocket (ws) + Drizzle ORM + PostgreSQL
- **Mobile:** iOS via Capacitor
- **Animation:** Framer Motion, canvas-confetti

### Directory Structure
```
client/src/
├── pages/               # Route components
│   ├── Welcome.tsx      # Home/landing page
│   ├── Game.tsx         # Main single-player racing (~3850 lines)
│   ├── Multiplayer.tsx  # 1v1 multiplayer racing (~2100 lines)
│   ├── Garage.tsx       # Dashboard (settings, stats, racer log)
│   ├── StrategyGuide.tsx # Math reference guide
│   ├── ReactionTest.tsx # Reaction time mini-game (F1 lights)
│   ├── Regulations.tsx  # Game rules
│   ├── Leaderboard.tsx  # FP + GP + Quick Race boards (Supabase) with a local "Your Best" tier
│   ├── RacerLog.tsx     # Standalone race history log
│   ├── TrophyCabinet.tsx # Trophy cabinet: daily streak, season weekends, badges, fact growth
│   ├── SeasonMap.tsx    # Season Map (/map): the 2026 calendar on a world map; a pin starts that round's Grand Prix weekend
│   └── not-found.tsx    # 404 error page
├── components/
│   ├── ui/              # 55 Shadcn/ui components
│   ├── layout/          # GameLayout wrapper
│   ├── finish/          # FlagSweep.tsx (flag + crossing moment), RaceReport.tsx (the finish screen)
│   ├── RewardStrip.tsx  # re-exports only: TIER_COLORS, STREAK_LEVEL_COLORS, RewardOutcome now live in lib/raceReport.ts
│   ├── TrophySplash.tsx, BadgeTile.tsx, DailyStreakCard.tsx, GrowthPanel.tsx  # rewards UI
│   └── ErrorBoundary.tsx # React error boundary
├── lib/
│   ├── gameLogic.ts     # Core game engine + GameState store (~940 lines)
│   ├── trophies.ts, dailyStreak.ts, factMastery.ts  # reward models (pure, tested)
│   ├── raceReport.ts    # finish-screen model: timings, input guards, key ownership, layout choice, race control messages, colour tables (pure, tested)
│   ├── seasonCalendar.ts, grandPrixWeekends.ts  # every 2026 round (pure, tested) + its art; featuredWeekend() = this week's round, or the track of the day
│   ├── trackOfTheDay.ts # which round is featured today between seasons (pure, tested)
│   ├── worldMap.ts      # Season Map geometry: Mercator projection, viewBox fitting, pin spreading (pure, tested)
│   ├── queryClient.ts   # React Query config
│   └── utils.ts
├── hooks/
│   ├── use-mobile.tsx   # Mobile detection
│   ├── use-featured-weekend.ts # the featured weekend, rolling over at local midnight (Hub)
│   ├── use-stray-tap-guard.ts # a finish dialog's 400 ms stray-tap guard (name prompt, trophy splash)
│   └── use-toast.ts     # Toast notifications
└── assets/              # Images (Oxanium font loaded via Google Fonts)

server/
├── index.ts             # Express entry point
├── routes.ts            # REST API (room management)
├── websocket.ts         # Real-time multiplayer (~900 lines)
├── storage.ts           # Abstract data layer (DB/memory fallback)
├── static.ts            # Static file serving
├── db.ts                # Database connection
└── vite.ts              # Vite dev server integration

shared/
└── schema.ts            # Drizzle ORM tables + Zod schemas

ios/                     # Capacitor iOS project
script/build.ts          # Custom build script
```

### Path Aliases
- `@/*` → `client/src/*`
- `@shared/*` → `shared/*`
- `@assets/*` → `attached_assets/*`

### State Management
- **Single-player:** localStorage via `useGameState()` hook. The saved blob is the source of truth: every mutator goes through `mutateGameState` (load → apply → save synchronously → notify subscribers) and instances follow each other's saves, so a long-lived instance such as `MenuMusic` in `App.tsx` can never overwrite what a page just saved. `MenuMusic` plays on the routes in `isMenuMusicRoute` (`lib/menuMusic.ts`), which include every `/game/<mode>` setup card; Game pauses it from the red lights on by sending `racingStateChange`. Never call `setState` with a whole stale copy; add a pure `apply*` function and wrap it in `mutate`.
- **Drivers:** The Hub and Garage switch between Junior and Pro (`lib/driverProfiles.ts`). Junior keeps all original keys. Use `profileKey` at read/write time for per-driver records and preferences, including school, reaction and Lane Racer progress. Pro uses `:pro`. The active selection is held per tab and remembered for the next launch. Sound follows a switch, while Team Radio defaults on for Junior and off for Pro. A reset affects only the active driver.
- **Session data:** sessionStorage for lap times (cross-component, scoped to the active driver)
- **Series selection:** localStorage `lastSelectedDriverId` — persisted when selecting a series in single-player, read as default in multiplayer
- **Server state:** React Query (available but minimally used)
- **Multiplayer:** PostgreSQL for room persistence, WebSocket for real-time sync

### Web-only chrome (browser builds)
The same bundle ships to the web and the iOS app. These pieces exist for browsers and are inert (or unreachable) inside the app:
- `client/src/lib/webMeta.ts` + `WebMeta` in `App.tsx`: per-route tab title and `theme-color`; returns early on `Capacitor.isNativePlatform()`.
- Vercel Web Analytics (`<Analytics />` from `@vercel/analytics/react` in `App.tsx`): rendered only when `WEB_ANALYTICS` (not native), so the iOS app (a kids' app) sends nothing.
- `client/index.html`: `<title>`, description, absolute `og:image`/`og:url` (canonical `https://mathracer2026.io`), `<link rel="manifest">`. Backed by `client/public/manifest.webmanifest`, `icon-192.png` + `icon-512.png` (resized from the iOS app icon) and `opengraph.jpg` (1200×630 share card).
- `client/src/pages/not-found.tsx`: branded 404, reachable only from a typed or stale URL.
- Full-height screens use `h-dvh` / `min-h-dvh` (and `dvh` inside HUD `clamp()` sizes), never `h-screen` / `vh`: phone browsers hide the bottom of a `100vh` box behind the address bar, while inside WKWebView `dvh` equals `vh`.
- The Figma html-to-design capture script is injected from `main.tsx` only when `import.meta.env.DEV`.
- Mouse hover: `markWebDocument()` (`webMeta.ts`, called first thing in `main.tsx`) stamps `data-web` on `<html>` only when not native. The `web-hover-*` classes at the end of `index.css` match only under `html[data-web]` inside `@media (hover: hover) and (pointer: fine)`, so the app (even an iPad with a trackpad) and touch browsers never get them. To give a web control a hover, append one of `web-hover-glass`, `-glass-within`, `-brighten`, `-darken`, `-fade`, `-text` or `-wash`. A plain Tailwind `hover:` also fires inside the app on an iPad with a trackpad. Keep `@property` and any `:has()` that depends on `:hover` out of that block: each one changes the iPad app even though nothing matches there (that `:has()` alters how WebKit rasterises scaled images).

### Rewards (since 1.3.15)
Settled once per finished session by one effect in `Game.tsx` (`gameStatus === 'finished'`, re-armed when the screen leaves `finished`); the finish screens show the result in `RaceReport` (see Finish screen below).
- **Trophy cabinet** (`lib/trophies.ts`, `/trophies`): one trophy per Grand Prix weekend, id `gp:<season>:<round>:<circuitId>` (so a returning circuit gets its own slot). Race Day finished = bronze, beat the bot = silver, pole + win = gold; never downgraded. `TrophySplash` celebrates a new or upgraded trophy. Quick Race and Free Practice earn no trophy. The weekend's `season` (`CURRENT_SEASON` in `lib/seasonCalendar.ts`) and `round` feed the id, so a weekend raced from the Season Map fills its own round's slot. Tiles show a three-letter code, since most names don't fit a phone-width tile: `trophyCode` reads `TROPHY_CODES`, keyed by circuitId (the host country's F1 nationality code, or a city code for a country's second or third race, e.g. MIA and LVG beside USA); a circuit with no row shows the first three letters of its name. The full name stays in the tile's `title`, `TrophySplash` and the Hub, and `/weekend` reuses the table's keys as circuitIds.
- **Badges** (`BADGES` in `trophies.ts`): the old `everything-is-purple` plus milestones (`first-win`, `laps-100`, `laps-1000`, `gp-all-purple`, the streak badges `streak-7/14/30/50/100` generated from `STREAK_BADGE_DAYS`, `facts-50`, `superlicence`), evaluated by the pure `evaluateMilestones`. `superlicence` is the one badge not derivable from `GameState`: the licence lives in its own localStorage keys, and `gameLogic`/`trophies` cannot import `drivingSchoolLicence` (it would cycle via `drivingSchool` → `gameLogic`), so Hub passes `settleMilestones({ superlicence: true })` on mount — which also catches players who graduated before the badge existed. `applyMilestones` (gameLogic.ts) settles them from the saved state; `touchDailyStreak()` runs it on every counted session in any mode, and Game.tsx's `settleMilestones()` adds the mastery and Race Day ones. `announceRewards` (lib) sends one combined toast per session from Lane Racer, Driving School and Multiplayer (text from the pure `rewardToast`), because the toaster shows one toast at a time (`TOAST_LIMIT = 1`) and separate toasts would replace each other; Game sends none, since the race report shows the news. `BadgeTile` shows them; locked tiles keep their name, dimmed.
- **Race result timing**: `playerCrossedLineRef` in Game.tsx is set when the final answer lands and stops the bot's pending lap timer, so Race Day's 600 ms hand-off to `finishRace` cannot hand the bot a finish the player already beat.
- **Daily streak** (`lib/dailyStreak.ts`, `GameState.dailyStreak`): consecutive local calendar days with a finished session; counted by `touchDailyStreak()` from the Game finish effect, a cleared flashcard stage, a completed Lane Racer race and a finished multiplayer race (not a crash). `DailyStreak.recentDays` keeps the last 7 counted days (nothing reads it since the card switched to streak-day dots). **Pit stops** (`DailyStreak.pitStops`, max 2): one is earned whenever the count reaches a multiple of 7 (not at the cap); when a session counts after missed days they are spent to cover all of them, or none (then the streak resets and keeps them). A covered day adds nothing to the count. `streakGap` is the single source for counting (`advanceDailyStreak`), `streakStatus`, `liveCount` and the card, so they never disagree; covered days are not stored. A gap of 0 or less (same day, a clock set back, a flight west) changes nothing. **Levels** (`streakLevel`): orange 1–6, bronze 7, silver 14, gold 30, purple 100, coloured by `STREAK_LEVEL_COLORS` (`lib/raceReport.ts`; `TIER_COLORS` lives there too). `DailyStreakCard` tops `/trophies`: the live count in its level colour, pit stops held, seven dots numbered by streak day (`streakDots`: day 1 on the left, a new row every 7 days in step with pit stops, so "6 days to bronze" is six empty dots; today's dot is a dashed ring until it counts; a covered day adds no dot) and one line (`nextStreakGoal`, e.g. "14 days to gold and the 30-day badge"); at-risk amber only on the line and today's ring. The Hub shows no streak. Distinct from `GameState.streak`, the per-answer streak inside a race.
- **Fact mastery** (`lib/factMastery.ts`, `GameState.factStats`): per-fact stats keyed from `Question.num1/num2/operation` (`factKey`; Variables use the display). Each `lapResults` row carries `fact`; the AERO duplicate is `isBonus` and skipped. A fact is mastered after `MASTERY_MIN_CORRECT` clean answers with an EWMA under `MASTERY_MS[operation]`. `pickCallout` produces "You got faster at 7 × 8"; `GrowthPanel` shows mastered vs learning per operation. Store capped at `FACT_STATS_CAP`.
- `GameState.unseenRewards` holds trophy/badge ids not yet viewed; the Hub's GARAGE card and the Garage's Trophies tile show the count, and opening `/trophies` clears it.
- **Championship** (`lib/championship.ts`, `/championship`): derive the standings and four regional cups from the current season's best trophies, never a separate points ledger. Bronze = 15, silver = 25, gold = 26. Replaying a round can upgrade its result but never add a second one. Each region's lowest trophy sets the cup tier once all its rounds are finished. The title requires first place after all rounds. Badges: `regional-cup`, `season-champion`, `daily-5`, `pro-win`. `coins`, `SHOP_ITEMS` and the per-answer `streak` are not championship points.

### Finish screen
One finish for every Game mode (Quick Race, Daily GP, Race Day, Qualifying, GP Practice, Free Practice): a chequered flag over the race screen, then `RaceReport` (`components/finish/RaceReport.tsx`). Timings, guards, messages and colour tables are in the pure `lib/raceReport.ts` (`FINISH_TIMING`, tested); the flag and the crossing moment (clock, headline slam, verdict) are in `components/finish/FlagSweep.tsx` (`FlagSweep`, `FinishMoment`).
- **Sequence:** the final answer, then (Race Day only) its `raceDayFlashMs` (600 ms) answer flash before `finishRace`; `gameStatus` turns `finished` and `FlagSweep` sweeps in over the race screen, which `finishRace` leaves as it stood (keypad locked); at `flagCoverMs` (550 ms) `finishCovered` swaps it for `RaceReport`, whose own `FlagSweep` (`offsetMs`) carries the sweep on; the moment runs to `momentEndMs` (2100 ms); `onMomentEnd` sets `finishMomentDone`, which lets the name prompt show (first leaderboard submission only, when no `playerName` is saved) and then the `TrophySplash` (Race Day, new or upgraded trophy, after the prompt); the report then builds (lap strip, race control messages one by one, buttons) and settles. Reduced motion skips the sweep and the moment and settles at once: Game renders the finished branch on the first finished render (`finishScreenUp`), so no frame of the finished race screen paints.
- **Clock:** `playerCrossedLineRef` is set when the final answer lands and the timer interval stops writing `elapsedTime`, so the frozen time is the final answer's.
- **Hold:** `hold` (a RaceReport prop) means a dialog is over the report; Game passes `showNamePrompt || trophyPending || showAnalytics`. The moment stays skippable while one is pending; after the moment a held report waits (`held`) and ignores keys and taps until the dialog closes.
- **Input guards** (`finishInputAction`, `buttonsArmed`): a skip needs `skipGuardMs` (700 ms) since the flag started, by Enter, Space or a tap; a tap skip calls `preventDefault` on the pointerdown so the name prompt that opens next keeps focus. Key repeats do nothing, and neither do keys that belong to a focused control (`finishKeyTarget`, `keyOwnedByFocus`): a text field anywhere, or a button or link inside the report. A focused control outside the report, such as App's mute button, never takes Enter or Space while no dialog is on screen (`blockOutsideActivation`): the report takes the key as its own input, and the race-screen `FlagSweep` blocks it for the 550 ms before the report mounts. On the settled report only Enter acts (it presses the primary button), and only `buttonGuardMs` (400 ms) after the buttons appear, so a stray tap or Enter cannot leave the screen.
- **Dialog guards:** the name prompt and `TrophySplash` can open on the tap that skips the moment, so their buttons ignore clicks and taps for `buttonGuardMs` after they appear (`useStrayTapGuard`); typing in the prompt's field works at once. The splash focuses "See race result", so Enter continues on desktop, and its buttons ignore a held (auto-repeated) Enter or Space (`heldPress`).
- **Layout** (`finishLayout`): one column (header, lap strip, race control messages, buttons) on phones and iPad portrait; two columns on desktop and in iPad landscape (`wide`), the header and lap strip on the left, messages and buttons on the right. A phone browser held in landscape gets the two columns too (`compact`: tighter padding, 50 and 42 px buttons, a 10 px floor under the verdict), since the one column would push the buttons below a 360 px tall viewport; the iPhone app is portrait-locked and never gets it. Lap cells are 10 per row up to 50 laps, 20 beyond. Quick Race and Race Day open the Debrief from the lap strip (`onLapsClick`). In a desktop window under 900 x 720, where `#root` is zoomed (`appliedStageZoom`), the headline does not glide from the moment into the header (framer-motion would start it displaced); it fades in where it ends.
- **Rewards:** shown as race control messages (`raceControlMessages`: trophy, score or personal best, level, badges, daily streak, pit stop, mastery callout, cycles) built from `RewardOutcome`. Game sends no reward toast.
- **Checking it without a race:** `/dev/finish` (`pages/DevFinish.tsx`, lazy-loaded only when `import.meta.env.DEV`, so the production build drops it) replays every mode from fixtures with options for win, lap count, trophy, badges, streak, a stand-in name prompt (Hold), reduced motion and sound (off by default). It writes nothing and finishes no race, so use it instead of finishing one on the dev build, which writes to the production leaderboard.

### UI text
- No emojis anywhere a player can see them (the user's rule): use text, colour and lucide icons. Typographic symbols such as ✓ and the ← → ⌫ ↵ key glyphs are fine.

### Key Files
- `/client/src/lib/gameLogic.ts` - Question generation, bot timing, difficulty curves, sector colors, the GameState store and `useGameState()`
- `/client/src/lib/trophies.ts`, `dailyStreak.ts`, `factMastery.ts` - Reward models (pure, each with a test)
- `/client/src/pages/Game.tsx` - Main race gameplay with power-ups
- `/client/src/pages/Multiplayer.tsx` - 1v1 multiplayer implementation
- `/client/src/pages/Garage.tsx` - Dashboard (settings, telemetry stats, racer log)
- `/server/websocket.ts` - Multiplayer game state machine
- `/shared/schema.ts` - Database schema and TypeScript interfaces

## Game Mechanics

### Circuits (Math Operations)
| Circuit | Operation | Theme |
|---------|-----------|-------|
| SPA | Addition | Longest Lap |
| Monaco | Subtraction | Street Circuit |
| Monza | Multiplication | Temple of Speed |
| Suzuka | Division | Figure-8 Track |
| Silverstone | Variables/Algebra | Home of F1 |

### Difficulty Levels
Adaptive stops at F1. Pro is a separate level, never an automatic promotion.
- **Karting**: Addition ~1–10; times tables up to 5
- **F3**: Addition ~1–20; times tables up to 8
- **F2**: Addition ~5–30; times tables up to 10
- **F1**: Addition ~10–50; times tables up to 12 (kid-reachable summit)
- **Pro**: larger mental arithmetic, extended tables and two-step algebra. The Pro driver races the whole GP weekend at this level. Quick Race and Free Practice honour the level picker.

### Power-Up Systems

Single-player power-ups are Grand Prix only (`powerUpsEnabled = isGrandPrix` in Game.tsx, all three phases); Multiplayer has its own per-room toggle. Quick Race and Free Practice hide the buttons, get no AERO zones (`getSessionAeroZones` in gameLogic.ts returns none) and harvest no OVERTAKE energy, so the `-` and `+` keys do nothing there. Hiding the buttons is not enough on its own: the race keydown handler fires both keys in every mode.

**OVERTAKE (Energy Bar)**
- Charges by answering correctly (faster = more energy)
- Activates when behind opponent and within 2 sectors (disabled once opponent finishes)
- While active: **2x progress** per correct answer + **1.5x harder questions** (0.5 boost factor)
- Energy drains over time (100% = 5 seconds max)
- Manual deactivation preserves remaining energy
- Wrong answer depletes ALL energy immediately

**ACTIVE AERO (DRS Zones)**
- Normal mode: 2 zones (at 25% and 65%)
- Sim mode: 5 zones (at 15%, 30%, 50%, 70%, 85%)
- Grants 2x sector boost
- Harder question when active (bumps to next difficulty level via `getHarderDifficulty`)

### Bot AI
**Progress Speed** (time per lap advance): Karting 4000ms → F1 2000ms, ±30% random variation
**Response Time** (for sector color comparison): Karting 2500ms → F1 6000ms base
- Operation modifiers: Addition 0.85x (fastest) → Variables 1.25x (slowest)
- Complexity analysis: carry/borrow counting, digit analysis
- Randomness: ±25% variation on response time

### Penalty System (Per-Question Retry)
- Each question allows up to 4 attempts
- Wrong answer turns the typed answer red for 0.6 s with no message, as a correct one turns it green (Race Day flashes the whole screen instead: red, or the sector colour). The slot under the answer shows only FINAL LAP
- **Team radio** (`lib/answerReveal.ts`, every Game.tsx mode): the 1st miss is a free retry. The 2nd miss on the same question (`REVEAL_AFTER_MISSES`; `wrongAttemptsRef` counts misses in every mode) reveals the answer once the red flash clears: ghost digits inside the answer element itself (`RadioDigits` in `PhoneQuestionPane` and the desktop `QuestionPane`, colour token `--color-radio`), never in the FINAL LAP slot, with `playRadioChirp` when sound is on. The keypad and keyboard then lock for `RADIO_HOLD_MS` (1.5 s, `radioHold`); the bot keeps driving. Typed digits replace the ghost from the left and the answer stays up until typed; later misses keep it up with no second hold. The revealed question is asked again `REASK_AFTER` (3) questions later in the same session (`queueReask`/`takeReask`), never in place of the harder question OVERTAKE asks for. Its `lapResults` row carries `wrongAttempts`, so fact mastery never counts it clean. The Team Radio row under the Garage tiles (`GameState.teamRadioEnabled`, on by default, `toggleTeamRadio`) switches it off in every mode, flashcards included: no reveal, hold, chirp or re-ask, and a red flashcard moves straight on. Multiplayer and Lane Racer have no team radio
- 4th wrong attempt on the same question: DNF/Crash (race ends)
- Wrong answer during AERO: AERO deactivated, same retry system applies
- Practice mode: no penalties, infinite retries (the team radio, when on, still comes on at the 2nd miss)

### Race Configuration
- Standard: 20 questions per race
- Simulation mode: Circuit-specific lap counts (44-78 laps)
- 2025 F1 driver roster for grid positions

### Season state: this week's round or the track of the day
`CURRENT_ROUND` in `lib/seasonCalendar.ts` is this week's round while a season runs and `null` between seasons. It has been `null` since 1.4.0, after Round 23 / Abu Dhabi closed 2026; `CURRENT_SEASON` stays 2026 because trophy ids depend on it.
- **Track of the day** (`lib/trackOfTheDay.ts`): `trackOfTheDayRound(day)` counts whole local days since `TRACK_OF_THE_DAY_EPOCH` (2026-01-01), times 7, mod 23, as an index into `SEASON_CALENDAR`. Seven and 23 share no factor, so a circuit never comes up two days running and any 23 days cover all 23. The Daily Grand Prix calls this same function.
- `featuredRound()` (trackOfTheDay.ts) and `featuredWeekend()` (grandPrixWeekends.ts) return this week's round when `CURRENT_ROUND` is set, otherwise the track of the day. `lib/currentGrandPrix.ts` and `CURRENT_GRAND_PRIX` are gone.
- **Never read the date at module level:** `App.tsx` imports every page eagerly, so a module-level value would freeze at launch. Game, Lane Racer, Multiplayer and Leaderboard capture the featured weekend once per visit (`useState(() => featuredWeekend())`), so a session that crosses midnight keeps its track, board and local best. The Hub uses `useFeaturedWeekend()` (`hooks/use-featured-weekend.ts`), which rolls over at local midnight and re-checks on `visibilitychange` and `focus`.
- **What follows it:** the Free Practice subtitle, the starting tracks for Quick Race and Free Practice, Lane Racer's and Multiplayer's default track, and the Leaderboard's first circuit. The Hub's top banner starts Daily GP on the track of the day, independent of the weekly round.
- **Weekend Briefing removed in 1.4.0:** `pages/GrandPrixInfo.tsx` is deleted and `/grand-prix` redirects to `/map` (`App.tsx`). `lib/grandPrixHistory.ts` stays: Game.tsx still falls back to its `detailMapImage` for setup-card art.
- **Bringing weekly mode back (2027):** set `CURRENT_SEASON` and a `CURRENT_ROUND`, replace the calendar rows with the new season's (each without a `weekend` until rotated to, so it stays closed: openness only checks for a `weekend`), and follow the `/weekend` skill. In season the Hub's season view adds a weekly GRAND PRIX card, the Map shows the red pin and its legend, and the Leaderboard lists newest first.

### Game Modes

**Daily Grand Prix** (`/game/daily`)
- `dailyRace` in `lib/dailyChallenge.ts` seeds the track, operation, 20 questions and rival times by local start date and level (Junior F2, Pro fixed Pro). Race Again reads the date afresh. Hints and the Team Radio hold still work but there is no scheduled re-ask or bonus lap.
- Daily completions and best scores live in `GameState.dailyCompletions` keyed by date. No global submission or weekend trophy. A finish counts for the streak and mastery.

**Quick Race** (`/game/quick-race`, Season menu)
- Race the bot on any open circuit, starting on the featured track. Choose maths, adaptive or fixed level, and 10, 20 or 40 laps. First visit defaults to Addition and 20 laps.
- Every finish posts to the Quick Race board and feeds the streak, mastery and milestone badges; no weekend trophy

**Grand Prix Mode**
- Races any open round from the Season Map (`/game/grand-prix?round=N`), with player-selected operation. Between seasons the Hub's GRAND PRIX card opens `/map`, and a bare `/game/grand-prix` redirects there (`gpMissing` in Game.tsx); in season the card starts this week's round
- Three sequential phases: Practice (30 Qs, dynamic difficulty) → Qualifying (20 Qs, locked difficulty, determines pole) → Race Day (sim-length, pole = 2-sector head start on first correct answer)
- Difficulty locked after practice phase for the entire weekend
- Power-ups (OVERTAKE, AERO) on in all three phases, the only single-player mode with them

**Season Map** (`/map`, under the Hub's season card beside Championship and Free Practice; `pages/SeasonMap.tsx`)
- The season lives in `lib/seasonCalendar.ts`: one `SEASON_CALENDAR` row per round (23), each with circuitId (a `TROPHY_CODES` key), names, lat/lng, map region and, once rotated to, its `weekend` text settings. It has no asset imports so the tests can load it; each raced round's flag, silhouette and optional setup map are in `lib/grandPrixWeekends.ts`, whose `weekendForRound` merges the two. `featuredWeekend()` there picks the weekend the rest of the app starts on (see Season state above).
- A round is open (`isRoundOpen`) once its `weekend` is filled in: rounds open when the weekly rotation fills them, not on their date. All 23 of 2026 are open. A row without a `weekend` shows dimmed with its `raceDate`; clicking one only says when it opens, and the "Coming up" legend shows only while such a row exists.
- The world view shows a bubble per region (Americas, Europe, Middle East, Asia-Pacific); clicking one glides the `viewBox` into it (`?region=` in the URL, Escape zooms out). Pins show the round number and `TROPHY_CODES` code, a tier-coloured ring once a trophy is earned, red for this week (in season only, with a "This week" legend; nothing is red while `CURRENT_ROUND` is `null`). `spreadPins` pushes crowded pins apart (Sepang and Singapore) with a leader line to the true spot. The page breaks out of `GameLayout`'s width cap so the map fills the window at any size.
- An open pin goes to `/game/grand-prix?round=N`. Game.tsx reads it (`parseWeekendRound` + `weekendForRound`) into `gp`, which every Grand Prix read uses (setup card, trophy, local best, Race Day leaderboard row); a missing, unknown or not-yet-open round falls back to this week's in season, and redirects to `/map` between seasons. With `?round=` present, the setup card's back arrow, `quitToPaddock`, the Race Day finish button and the crash screen's button all go to `/map?region=<region>` ("Back to Map"); a weekend started from the Hub keeps its usual exits.
- The outline is `client/src/assets/world_map.svg` (Natural Earth 1:50m via world-atlas, simplified; its header comment has the source and projection constants, which match `MAP_SIZE`/`LAND_NORTH`/`LAND_SOUTH` in `worldMap.ts`). SeasonMap fetches it and draws its `land` and `borders` paths inline.

**Free Practice** (`/game/free-practice`; the code still calls it Pre-Season Testing / PST in places)
- Starts on the featured circuit (the track of the day between seasons) with player-selected operation. The setup card's TRACK row (Free Practice only, first row) picks any open round; the eyebrow reads "Track of the day · Free Practice" on today's track and "Round N · Free Practice" on another. The track is held per visit (`fpRound`), and the card keeps a stable `motionKey` so changing it does not replay the entry animation
- Session length selectable at setup: 25, 50, or 100 laps (persisted as `freePracticeLaps`); every finished session records a local personal best (`state.localBests`), but only full 100-lap sessions submit a score to the global leaderboard
- "End Session" before the session ends navigates home with no local or global entry
- Dynamic difficulty adjusts per-answer based on response time and accuracy
- Score formula: `(laps / time) * accuracy * difficultyMultiplier * 1000` (max 100,000)
- Difficulty multipliers: beginner=1.0, easy=1.5, medium=2.0, hard=3.0
- Session log shows stint-by-stint breakdown during racing
- Name prompt on first submission (max 20 chars)

**Driving School (Superlicence path)**
- Flashcards: 10 gated stages of 20 cards. A card is purple when answered correctly within `PURPLE_TIME_FACTOR` (1.5×) of a deterministic expected bot time (`expectedBotTimeMs`, no random roll); correct but slower is green; wrong is red, and with the Team Radio switch on, once the red flash clears the card shows its answer as ghost digits (`RadioDigits`, no key hold) for the kid to type before moving on; the card stays red (switched off, it moves straight on). A stage clears at the end of a lap with no reds and at least `PURPLE_MAJORITY` (15) purples; purples persist and only non-purple cards return next lap.
- Licence = all 10 stages + Reaction Test best under `REACTION_LICENCE_MS` (400 ms) + one Lane Racer win. It **gates nothing** — the Grand Prix is open to everyone — it earns the `superlicence` badge and shows the one-time `SuperlicenceSplash`. The school used to be a wall; the slope was too steep for a kid to reach the headline mode, so the gate was retired and the licence kept as an achievement. `grandPrixDevBypass` survives but now only skips the weekend's phase order (practice → qualifying → race) on the dev server.

### Racing HUD Variants (Game.tsx)
Each mode has its own HUD rules. A layout change in one does not imply the same change in the others; verify the mode you touched and leave the rest alone unless asked.
- **Race Day** (`isGpRace`): GameLayout header hidden; LAP x/y and RETIRE are absolute labels top-left/top-right; no progress grid; question + answer centered in the column with viewport-only sizes and a transform offset on the question; clock sits above the keypad; whole screen flashes on answer.
- **GP Practice / GP Qualifying** (`largeTenCol`): logo header, mode badge row with pause; clock at top of the column; large 10-column grid (3×10 practice, 2×10 qualifying) with cells capped at 32px; question + answer sized from the column's own height (`cqh`) so they never spill onto the grid. Practice adds the dynamic difficulty label under the clock.
- **Free Practice / PST** (`isPracticeMode && !isGrandPrix`): BOX button in the header instead of a badge row; single fluid 20-column grid (cells shrink to fit the phone width); series label above the keypad; "Limits" counter.
- **Quick Race**: badge row with pause; level, warnings and a dual grid with up to 20 columns (player above bot).

**iPad** (`client/index.html` stamps `data-ipad-scale` on `<html>` for iPads only): the phone layout is viewport-scaled to fill the screen (600px-wide layout, at least 800px tall), so nothing above changes per device. In iPad **landscape** the racing screen splits into two panes (`index.css`, `useIpadLandscape`): timer, question, answer and sector grid on the left, keypad on the right. Race Weekend modes (Free Practice and the Grand Prix weekend) race in landscape on iPad via `@capacitor/screen-orientation` (`lib/orientationLock.ts`): the setup card still follows the device, and pressing Start on a portrait-held iPad shows a "Turn your iPad" prompt that holds the lights until it rotates, then locks landscape; the lock is released back at setup and on unmount. `UIRequiresFullScreen` is set in Info.plist because iPadOS ignores orientation locks for multitasking-capable apps. iPhone stays portrait-only and phone browsers are untouched.

**Desktop and laptop browsers** (`lib/layoutMode.ts`, `hooks/use-layout-mode.ts`): `detectLayoutMode()` returns `desktop` when the build is not native, `data-ipad-scale` is absent and the pointer is fine with hover, at any window size; `main.tsx` stamps `data-desktop` on `<html>` and keeps it in step on resize (as does the hook). **Desktop stage:** the layout never lays out smaller than `DESKTOP_MIN_WIDTH` x `DESKTOP_MIN_HEIGHT` (900 x 720, the height the setup card needs); in a smaller window `applyDesktopStage` (from `main.tsx` on every resize) lays it out at that floor in the window's shape and zooms `#root` down to fit, so it shrinks like a picture with no scroll. It sets `--stage-w` / `--stage-h` in px on `<html>` (`:root` defaults `100vw` / `100dvh`, so phone and iPad are untouched): anything that renders on desktop uses `var(--stage-h)` / `calc(var(--stage-h)*0.N)` instead of `dvh` / `vw`, which the zoom would not follow. Zoom sits on `#root`, not `<html>`, so confetti and the Select popup (portalled to `<body>`) keep full size; Lane Racer's 3D `<Canvas>` measures with `resize={{ offsetSize: true }}` for the same reason. Test small windows in the browser pane at 768px wide or more: below that it emulates a touch phone. In that mode Game, Multiplayer and Driving School return the cinematic tree from `components/desktop/` inside `GameLayout wideContent`: `DesktopRaceScreen` takes corner slots. The question and answer (`QuestionPane`) fill the middle at room-reading size with the sector grid between them (`between` slot, `cellMax={22}`); the mode badge sits top-left; `HudClock` (clock, difficulty) and `HudPauseButton` sit together top-right (Race Day keeps its absolute LAP / RETIRE labels and pushes the row down with `topInset`); `HudMessages` plus `PowerUpControls` with the `−`/`+` shortcut chips bottom-right; and the one-row `KeyStrip` centred along the bottom. `QuestionPane` fills the centre slot: the grid and the status slot keep their height and the question and answer share the rest (each capped at a share of `--stage-h`, sized with `100cqh`), so a short window shrinks the numbers instead of spilling them over the HUD rows, which also paint above the centre (`relative z-10`, under the z-20+ race overlays). The phone JSX is left byte-identical and renders for every other mode, so the iOS app cannot change. Input is keyboard-first: the strip keys are clickable for mouse-only children and flash white on each physical press via `useKeyEcho` + the `key-flash` keyframes in `index.css` (display only, never submits). Multiplayer got the same physical-keyboard handler as Game. Lane Racer keeps its full-screen canvas and only adds `LaneKeyHints` (arrows / A D). Menu pages (Hub, Garage, Leaderboard, Trophies, Racer Log, Regulations, Strategy, Reaction Test) keep their phone column inside a **desktop frame**: `.menu-frame` in `index.css` caps it at 520px, centres it and applies `zoom: 1.15` under `html[data-desktop]` only. `GameLayout menuFrame` adds the class; Hub and Garage carry it on their own content wrappers. Nothing changes on phone or iPad.

### Leaderboard
- **Global tier (Supabase):** the client writes directly to `fp_leaderboard` (100-lap Free Practice), `gp_weekend_leaderboard` (GP Race Day) and `quick_race_leaderboard` (every finished Quick Race, one row per player × circuit × operation × laps, `beat_bot` flag shown as a P1 badge, no score bonus) via `client/src/lib/supabase.ts` (`upsertByBest`: one row per key, replaced only by a strictly higher score). DDL lives in `docs/superpowers/plans/2026-08-17-leaderboards-supabase.sql` followed by `docs/superpowers/plans/2026-12-22-quick-race-boards.sql`. Run them in that order for a fresh project. There are no server leaderboard routes: the legacy Express ones and the `pst_leaderboard` / `gp_leaderboard` / `lane_racer_leaderboard` tables were removed from the code in 1.3.15. The Supabase tables of those names still exist; `tablesFilter` in `drizzle.config.ts` keeps `db:push` from dropping them, so drop them by hand if wanted.
- **Local tier (on-device):** `GameState.localBests` keyed `board:circuitId:operation:session` (`fp` 25/50/100, `gp` practice/qualifying/race, `qr` 10/race/40 where race preserves 20-lap bests) via `client/src/lib/localBests.ts`. Every finished FP, GP or Quick Race session records one; the race report shows it as a race control message, PERSONAL BEST for a new best or SCORE with "Best N pts" under it, its points counting up, and `Leaderboard.tsx` shows a "Your Best" card above the global list with a hint until the player has a global row. Lane Racer has no board.
- **Circuit picker:** `Leaderboard.tsx` lists every open round's circuit (`openRounds()` from `lib/seasonCalendar.ts`), the featured one first (today's track between seasons), then calendar order (newest to oldest in season), labelled with the calendar's `circuitName`.
- Validation: score 0-100k, time 1s-1hr, mistakes 0-200, accuracy 0-100%

## Database Schema

```typescript
// multiplayerRooms table
- roomCode: varchar(4) unique  // 4-digit room code
- hostId, hostName, guestId, guestName
- circuitId, driverId
- status: "waiting" | "countdown" | "racing" | "finished"
- questions: jsonb array
- hostProgress, guestProgress, hostMistakes, guestMistakes
- hostFinishTime, guestFinishTime, winnerId
- powerUpsEnabled: boolean
- createdAt: timestamp
```

## API & WebSocket

### REST Endpoints
- `POST /api/rooms` - Create room (returns 4-digit code)
- `POST /api/rooms/:code/join` - Join room
- `GET /api/rooms/:code` - Get room details
- `PUT /api/rooms/:code/update` - Update settings before race

### WebSocket Events
**Client → Server:** `join_room`, `start_countdown`, `progress_update`, `race_finished`, `mistake_update`, `toggle_power_ups`, `energy_update`, `activate_overtake`, `deactivate_overtake`, `activate_aero`
**Server → Client:** `joined`, `room_ready`, `countdown_start`, `countdown`, `race_start`, `opponent_progress`, `player_finished`, `race_complete`, `player_disconnected`, `power_ups_toggled`, `energy_sync`, `overtake_activated`, `opponent_overtake_activated`, `overtake_ended`, `aero_activated`

### Multiplayer Flow
1. Host creates room via `POST /api/rooms` → gets 4-digit code
2. Guest joins via `POST /api/rooms/:code/join`
3. Both connect WebSocket and exchange events
4. Server validates sequential progress (can increment by 1, or 2 with AERO/OVERTAKE bonus)
5. Winner: Fewer mistakes > faster time

## Environment Variables

- `DATABASE_URL` - PostgreSQL connection (required for multiplayer)
- `PORT` - Server port (default: 5000)
- `NODE_ENV` - "development" or "production"

## Build System
- Client: Vite bundles to `/dist/public`
- Server: ESBuild bundles to `/dist/index.cjs`
- Custom build script: `script/build.ts`

## Mobile (Capacitor)
- App ID: `live.mathracer.app`
- App Name: `Math Racer`
- iOS: ContentInset 'never'
- Web directory: `dist/public`
