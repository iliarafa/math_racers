# Finish line: the chequered flag sweep and the race report

## Why

The user, looking at the iPad Quick Race result: "this needs redesign. it should be exciting and it
isn't. it should feel like you are really crossing the line."

Today the last correct answer jumps straight from the race to a plain white page (`GameLayout`'s
light shell): "RACE RESULT", a big black "P1", "World Champion", a few coloured reward lines and a
stats table. Confetti fires only when the bot is beaten (`finishRace`, `Game.tsx`). There is no
moment between the race and the page. The player is a child (nearly 9) on iPhone, iPad and laptop
browsers; finishing a race should feel like the best moment of it.

Decided with the user (brainstorm, 2026-12-08), each picked from animated mockups:

- **Crossing moment: A, the chequered flag sweep** (over B "the line rushes under you" and
  C "TV broadcast").
- **Results page: 3, the race report** (over 1 "big result, one panel" and 2 "rewards one at a
  time").
- Ships in **1.4.0** on `release/1.4`, before that branch is pushed.

Mockups (open in a browser; they load Oxanium and canvas-confetti from CDNs):
`docs/superpowers/specs/2026-12-08-finish-line-mockups/crossing-moment.html` (design A) and
`results-page.html` (design 3, both the laptop and the phone layout, won and lost).

## Goals

- Every finish in `Game.tsx` gets the crossing moment and lands on the race report: Quick Race,
  Race Day, GP practice, GP qualifying and Free Practice. (Every route that is neither Grand Prix
  nor Quick Race runs as Free Practice, `isPreSeasonTesting`, so the last `finished` branch in
  `Game.tsx` only ever renders Quick Race and Race Day.)
- One shared finish screen replaces the near-copies in `Game.tsx` (the `gameStatus === 'finished'`
  branches for Free Practice, GP practice, GP qualifying, and races).
- Same experience on phone, iPad (portrait and landscape) and desktop browsers, with a keyboard
  path on desktop.
- Skippable at any point: a child racing again and again must never wait for it.

## Non-goals

- Multiplayer and Lane Racer finish screens (their own pages; later, if wanted).
- The crash / DNF screen: a crash is not crossing the line. It stays as it is.
- The Debrief modal's content (it stays; the report links to it).
- Anything about what is recorded, scored or submitted: scores, local bests, leaderboard writes,
  trophies, badges, streak and mastery logic are unchanged. The report only shows what the game
  already records.

## Anti-goals (failure even if it works)

- A finish that makes a kid wait before racing again.
- A loss that feels like a punishment: a loss still crosses the line, just without confetti.
- Emojis anywhere (project rule: text, colour and lucide icons only).
- Any write to the production Supabase leaderboard while building or testing it.
- Any visible change to the iOS app outside the finish screens.

## The experience

### 1. The crossing moment (design A)

Times are from the moment the final correct answer lands (t = 0). Values come from the mockup and
are a starting point; the builder tunes them on device.

| t (ms) | What happens |
|---|---|
| 0 | The answer turns green as today. The race screen is still visible. |
| 0 to 1150 | A chequered flag panel wider than the screen sweeps in from the left with a slight skew, waves (skew flips) while covering the screen, and sweeps off to the right. Fully covered from about 500 to 650. |
| ~550 | Under the flag, the race screen is replaced by the dark finish background. |
| ~800 | The finish clock appears ("FINISH TIME"), its last digits flicker for ~300 ms, then freeze on the final time. |
| ~1150 | The headline slams in: scale 3.2 to 1 with an overshoot (~420 ms), the whole screen shakes for ~280 ms. On a win (or pole) confetti fires from both sides (gold, white, F1 red; same `canvas-confetti` as `TrophySplash`). |
| ~1600 | The verdict line letter-spaces in ("RACE WINNER"). |

Race Day already flashes the whole screen in the sector colour for 600 ms after the final answer
(`gpRaceFlash`, then `setTimeout(() => finishRace(...), 600)`). Keep that flash; the flag starts
when it ends, so the whole timeline shifts by 600 ms on Race Day.

Headline and verdict by mode:

| Mode | Headline | Verdict | Colour | Confetti |
|---|---|---|---|---|
| Quick Race, Race Day | `P{position}` from `getRaceResult()` | P1: "RACE WINNER"; otherwise "FINISHED" | P1 gold (`#facc15` with glow), else white | P1 only |
| GP qualifying | "P1" / "P2" (`grandPrixPolePosition`) | "POLE POSITION" / "FRONT ROW" | pole gold, else white | pole only |
| GP practice, Free Practice | the finish time, large | "SESSION COMPLETE" | white | none |

For the two practice modes the clock line is not repeated: the time is the headline.

The background is dark: a radial gradient warm near the headline on a win or pole
(`#2a1b09` to `#0a0a0c`), neutral otherwise (`#181a20` to `#0a0a0c`). The finish screen hides the
`GameLayout` header (`hideHeader`), like Race Day's race screen; the buttons carry the exits.

### 2. The race report (design 3)

After the verdict, the headline settles into the report's header and the rest builds in:

- **Header:** headline, finish time and verdict, plus an eyebrow `"<CIRCUIT> · <MODE>"`
  (`gp.name`, then QUICK RACE / RACE DAY / QUALIFYING / PRACTICE / FREE PRACTICE). On a phone the
  header sits top-left with the time beside the headline; on desktop it sits top-left of the left
  column. The move from the moment's centred headline to the header should be one continuous
  motion (framer-motion `layoutId` or equivalent), not a cut.
  Under the verdict, one small stats line (builder-check call, see below): races
  `"{n} MISTAKES · {accuracy}% ACCURACY"` (accuracy as computed today), qualifying, GP practice and
  Free Practice `"{n} MISTAKES"`. It keeps the number the position is derived from on screen
  (several misses on one question make only one red cell), and it is the only place mistakes
  show in the practice modes, where wrong answers never turn a cell red.
- **Your laps:** label `YOUR {raceLength} LAPS`, then one cell per `lapResults` row in order,
  coloured by `sectorColor` (purple `#7c3aed`, green `#16a34a`, yellow `#ca8a04`, red `#dc2626`),
  filling in left to right (60 ms apart in the mockup; cap the whole fill at about 1.2 s for long
  sessions). Under it, the counts per colour that occurred ("14 PURPLE  5 GREEN  1 YELLOW").
  `lapResults` includes the AERO / OVERTAKE bonus sectors (`isBonus`); they are cells on the race
  grid too, so they are cells here. 20 laps is two rows of 10; longer sessions (Race Day 44 to 78,
  Free Practice 25 / 50 / 100) use more, smaller cells and more rows. Where the mode has a Debrief
  button, tapping the strip opens the Debrief.
- **Race control:** a list of messages that tick in one after another (~300 ms apart), each a dark
  row with a coloured bar on the left, a small label and a value:

  | Order | When | Label | Value | Colour |
  |---|---|---|---|---|
  | 1 | Race Day trophy new or upgraded | TROPHY EARNED / TROPHY UPGRADED | `SILVER · ABU DHABI` | `TIER_COLORS[tier]` |
  | 2 | the mode records a local best (`localBestOutcome`) | PERSONAL BEST if `isNew`, else SCORE | `1,121 PTS`, counting up from 0 (~700 ms, ease-out); when not new, a second line "Best 1,121 pts" | green when new, else white/grey |
  | 3 | GP practice | LEVEL LOCKED FOR THE WEEKEND | the level label (e.g. F2) | white |
  | 3 | Free Practice | LEVEL REACHED | the achieved level label | white |
  | 4 | each new badge | BADGE UNLOCKED | the badge label, uppercase | `#a855f7` |
  | 5 | streak started / incremented / reset | DAILY STREAK | the same wording `RewardStrip`'s `streakLine` gives today | `STREAK_LEVEL_COLORS[streakLevel(count)]` |
  | 6 | a pit stop earned | PIT STOP EARNED | "You have N" | same as streak |
  | 7 | mastery callout | GETTING FASTER (for "You got faster at X") / FACT MASTERED (for "X mastered") | the fact, e.g. `8 + 7` | `#19c37d` |
  | 8 | Free Practice, `pstCycleCount > 0` | CYCLES COMPLETED | the count | white |

  A session that earned nothing new still shows the score message. A mode with no local best and
  no rewards shows only the laps and the buttons.
- **Buttons** rise in last. Each mode keeps exactly the buttons it has today, in the new dark
  style, with its primary action as the big button:

  | Mode | Primary (big) | Others |
  |---|---|---|
  | Quick Race | Race Again (green) | Leaderboard (yellow), Debrief, Back to Paddock |
  | Race Day | Race Again (green) | Leaderboard (yellow, GP only, as today), Debrief, Back to Map / Main Menu (as today) |
  | GP qualifying | Continue to Race (red, pulsing, as today) | Start Over |
  | GP practice | Continue to Qualifying (amber, pulsing, as today) | Start Over |
  | Free Practice | View Leaderboard (yellow) | Back to Paddock |

  The leaderboard notice (`leaderboardNotice`) and the local-tier note (`localBestNote`) stay as
  small lines under the buttons.

Layout: phone as in the mockup (header, laps, race control, buttons stacked); desktop and iPad
landscape as in the mockup's laptop frame (header and laps on the left, race control and buttons
on the right). The buttons must always be on screen without scrolling, on a small phone
(375 x 667, iPhone SE size) and at the desktop stage floor (900 x 720). If the race control list
cannot fit there, it scrolls inside its own area; the buttons never move off screen.

### 3. What waits for what

Order after the moment (headline and verdict shown):

1. **Name prompt**, only when a leaderboard submission is pending and the player has never given
   a name (first time ever on the device). It appears after the moment, not over it.
2. **Trophy splash**, Race Day only, when the trophy is new or upgraded (`TrophySplash`, unchanged).
   It must still come after the name prompt: its "trophy cabinet" link leaves the page, which would
   drop a pending entry (the existing reason for `!showNamePrompt` in its condition).
3. **The race report** builds in. When either of the above was shown, the report builds in after
   it is closed.

The reward toast (`announceRewards` in the reward effect) is not sent from `Game.tsx` any more: the
report shows the same news, and the toast would pop over the flag. Lane Racer, Driving School and
Multiplayer keep their toasts.

### 4. Skipping and keyboard

- Any tap or click, or Enter or Space on desktop, while the moment or the report is still
  animating jumps straight to the finished report (all cells, all messages, final score, buttons).
  It never skips past the name prompt or the trophy splash.
- Once the report has settled, Enter on desktop presses the primary button. The buttons stay
  clickable for mouse-only children.
- **Stray-input guard** (builder-check call). Enter submits every answer on desktop and children
  tap the keypad's Enter fast, so the burst that finishes the race must not also skip the moment
  and press a button:
  - nothing skips during the first ~700 ms after the final answer (until the flag covers the
    screen);
  - key auto-repeat (`event.repeat`) never skips and never presses a button;
  - Enter presses the primary button only for a key press that starts after the buttons are on
    screen, and after any skip;
  - buttons ignore taps and clicks for ~400 ms after they appear, including when a skip makes
    them appear at once.
- `prefers-reduced-motion`: no sweep, shake or confetti; the report appears already filled.

### 5. Sound

Two short sounds synthesised with Web Audio in `lib/raceSounds.ts`, like the existing race sounds:
a whoosh as the flag passes, and a soft tick per race control message. Both only when
`state.soundEnabled`. The "Simply lovely" clip for a win at F1 level plays as it does today.

## Constraints

- One bundle ships to the web and the iOS app. On desktop use `var(--stage-h)` / `--stage-w`
  rather than `dvh` / `vw` (the desktop stage zoom on `#root`); never `h-screen` / `vh`.
  Hover effects only via the `web-hover-*` classes (`index.css`).
- iPad: Race Weekend modes (Free Practice, the Grand Prix weekend) race in landscape on iPad
  and the orientation lock is only released back at setup or on unmount, so their finish screens
  are seen in landscape. The report must work in iPad landscape and portrait.
- The finish time shown must be the time at the final answer. Today, during Race Day's 600 ms
  hand-off the clock effect keeps ticking (`gameStatus` is still `'racing'`), so the finish page
  can show up to 600 ms more than the time recorded and submitted. If the new hand-off keeps the
  status at `'racing'` while the flag covers the screen, freeze the clock at the final answer.
  Fix the existing Race Day drift along the way.
- `playerCrossedLineRef` already stops the bot from finishing after the player's final answer;
  any longer hand-off relies on it.
- Confetti moves from `finishRace` to the headline slam.
- `cn()` (tailwind-merge) drops `leading-*` placed before a `text-[size]`; put line height after
  the size or in `style`.
- Testing must never finish a real race in the browser: `client/src/lib/supabase.ts` points at the
  production project. Hence the dev preview below.

## Approaches considered

Moment (shown animated, won and lost):

- **A. Chequered flag sweep (picked).** Reads instantly at any size, and works the same in every
  mode.
- B. The finish line rushes under the car (perspective road). More cinematic, but a 3D road over a
  white race screen is a bigger visual jump, and it is heavier on older phones.
- C. TV broadcast graphics (banner, timing tower, WINNER caption). Most F1-like, but more to read,
  and a two-row tower exposes that positions below P1 are derived from mistakes, not a real grid.

Results page:

- 1. Big result with one panel: calmest, fastest.
- 2. Rewards one at a time: each reward gets its own beat. The user leaned to it first.
- **3. Race report (picked by the user).** F1 timing-screen look; the 20 laps replay as sector
  colours; rewards tick in as race control messages. The score count-up from design 2 is kept
  inside the score message.

Build (builder's call, stated to the user):

- **One shared finish component for every Game.tsx mode (picked).** One place to get the
  timeline, skipping, layout and sounds right; removes four near-duplicate branches.
- Overlay the moment on each existing finish screen and restyle each separately: five copies that
  drift apart, and the light shell would still have to go in each. Rejected.

## Shape of the build

- `client/src/lib/raceReport.ts` (pure, no React, with `raceReport.test.ts`): the headline and
  verdict for a mode and outcome; the ordered race control messages from the reward outcome, the
  local best outcome, level, cycles and mode; the per-colour lap counts; the timeline constants.
  Tests cover each mode's headline, message order and presence, the nothing-earned case, the
  not-new score case, and lap counts including bonus sectors.
- `client/src/components/finish/FlagSweep.tsx`: the moment (flag, clock freeze, headline slam,
  shake, confetti, verdict).
- `client/src/components/finish/RaceReport.tsx`: the report (header, laps, race control, buttons),
  phone and desktop layouts, skip handling.
- `Game.tsx`: one finished branch rendering the new screen with mode-specific props; the single
  name prompt and the Debrief modal stay in Game; the hand-off and clock freeze; confetti and toast
  changes above.
- `lib/raceSounds.ts`: the whoosh and the tick.
- `client/src/pages/DevFinish.tsx` at `/dev/finish`, registered only when `import.meta.env.DEV`:
  plays the moment and the report for any mode and outcome (win / loss, pole / front row, new best
  / not, with and without badges, streak changes, pit stop, callout, 20 / 50 / 78 / 100 laps) from
  fixture data, with a replay button. It writes nothing to localStorage or Supabase.
- `CLAUDE.md`: a short "Finish screen" section (sequence, what waits for what, the dev preview),
  and the Rewards section's mention of the finish screens updated.

## Verification

- `npm test && npm run check && npm run build`.
- In the browser pane, `/dev/finish` at desktop 1280 x 800, the 900 x 720 stage floor, and the
  mobile preset: every mode, won and lost, skip by click and by key, Enter for the primary button.
- Sound muted during verification (`soundEnabled: false`); sounds checked once, briefly, on the
  dev page only.
- Real races: start one, then quit (Pause > Quit Race; Free Practice: BOX > End Session) to confirm
  nothing else in the race changed. Never finish one.
- iOS: build and sync from the worktree; on the iPhone 17 and iPad Pro 13 simulators open
  `/dev/finish` through live reload or a dev build, iPad in portrait and landscape.

## Calls made after the builder check

A reviewer read this document as its builder. Two questions came back; both were settled here
rather than asked, and are marked above:

- **Stray input** after the final answer (section 4): a short guard, so a fast double Enter or
  tap cannot skip the moment and land on Race Again or Back to Paddock.
- **Mistakes stay on screen** as one small stats line in the header (section 2), since the
  design-3 mockup had none.

## Left to the builder

Exact timings and easings, cell sizes per lap count, how the headline travels into the header,
how the race screen stays visible under the incoming flag (keep it mounted, or hand off once the
flag covers), the sound design, and component boundaries beyond the files named above.
