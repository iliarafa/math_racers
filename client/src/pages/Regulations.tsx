import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GameLayout } from "@/components/layout/GameLayout";
import { CURRENT_ROUND, CURRENT_SEASON, SEASON_CALENDAR } from "@/lib/seasonCalendar";
import { CHAMPIONSHIP_POINTS_BY_TIER as points } from "@/lib/championship";
import { DAILY_RACE_LENGTH } from "@/lib/dailyChallenge";
import { RACE_LENGTH } from "@/lib/gameLogic";
import { LANE_RACER_NAME } from "@/lib/modeNames";
import { REACTION_LICENCE_MS } from "@/lib/drivingSchoolLicence";

const featuredTrack = CURRENT_ROUND === null ? "the track of the day" : "this week's circuit";

/** Race Day's shortest and longest race distance across the season's circuits. */
const raceDistances = SEASON_CALENDAR.flatMap((r) => (r.weekend ? [{ laps: r.weekend.simLapCount, circuit: r.circuitName }] : []));
const shortestRace = raceDistances.reduce((a, b) => (b.laps < a.laps ? b : a));
const longestRace = raceDistances.reduce((a, b) => (b.laps > a.laps ? b : a));

interface Article {
  id: string;
  title: string;
  description: string;
  details: string[];
  richDetails?: { color: string; label: string; text: string }[];
  table?: { title: string; headers: string[]; rows: string[][] };
}

interface Chapter {
  id: string;
  numeral: string;
  title: string;
  articles: Article[];
}

const chapters: Chapter[] = [
  {
    id: "chapter-1",
    numeral: "I",
    title: "Race Procedures",
    articles: [
      {
        id: "driver-profiles",
        title: "Driver Profiles",
        description: "Pick Junior or Pro in the Paddock or Garage. Switch drivers on the same device without losing your place.",
        details: [
          "Junior — start here for kid-sized questions. Your existing progress stays with Junior. Team Radio starts on.",
          "Pro — try bigger numbers and two-step algebra. Team Radio starts off.",
          "Each driver keeps their own trophies, school progress, streak, best scores and mastered facts. Sound is shared.",
        ],
      },
      {
        id: "race",
        title: "Race",
        description: "Each correct answer moves you forward one lap. Quick Race, Track of the Day and Qualifying run 20 laps. Grand Prix Race Day runs the full race distance.",
        details: [
          "#Math",
          `You choose the math operation — Addition, Subtraction, Multiplication, Division, or Variables — wherever a race has a MATH selector (Free Practice, Grand Prix, ${LANE_RACER_NAME}, Multiplayer)`,
          `Quick Race uses ${featuredTrack}. Free Practice, ${LANE_RACER_NAME} and Multiplayer start there too. Use the arrows beside the map to pick another circuit in those modes.`,
          "#Difficulty",
          "Karting through F1 use kid-sized number ranges (Adaptive soft-caps at F1):",
          "Karting — addition/subtraction about 1 to 10; times tables up to 5",
          "F3 — about 1 to 20; times tables up to 8",
          "F2 — about 5 to 30; times tables up to 10",
          "F1 — about 10 to 50; times tables up to 12 (kid-reachable summit)",
          "Pro — multi-digit mental math and two-step equations. Adaptive stops at F1, so it never moves you into Pro.",
          `Free Practice, ${LANE_RACER_NAME} and Multiplayer offer Adaptive or a fixed level from Karting through Pro.`,
        ],
      },
      {
        id: "track-limits",
        title: "Track Limits",
        description: "In a race you have up to 4 tries per question. Practice lets you keep trying.",
        details: [
          "A wrong answer turns your answer red",
          "Team Radio — after a second miss, the answer appears. The keys pause for a moment, then you can type it to carry on.",
          "In Quick Race, Free Practice and Grand Prix weekends, a question the radio helps with comes back about three questions later.",
          "Track of the Day shows the same help but never adds a repeat. Everyone keeps the same question order.",
          `Switch Team Radio on or off in the Garage. It also helps with flashcards. It stays off in ${LANE_RACER_NAME} and Multiplayer.`,
          "4th wrong attempt on the same question results in a crash (DNF)",
        ],
      },
      {
        id: "sectors",
        title: "Sectors",
        description: "Answer times are color-coded based on your performance.",
        details: [],
        richDetails: [
          { color: "text-purple-400", label: "Purple", text: "personal best for that sector (race) or faster than half the expected time (practice)" },
          { color: "text-green-400", label: "Green", text: "correct and faster than the target time" },
          { color: "text-yellow-400", label: "Yellow", text: "correct but slower than the target time" },
          { color: "text-red-400", label: "Red", text: "required a retry on that question" },
        ],
      },
    ],
  },
  {
    id: "chapter-2",
    numeral: "II",
    title: "Technical Systems",
    articles: [
      {
        id: "overtake",
        title: "Overtake",
        description: "Build energy by answering correctly. Faster answers charge more energy. In single-player, power-ups are only for full Grand Prix weekends.",
        details: [
          "Activates when behind and within two sectors of your opponent (always available in Grand Prix Practice)",
          "2× progress per correct answer while active",
          "Questions are 1.5× harder (half a difficulty level)",
          "Energy drains over time once activated (100% energy = 5 seconds)",
          "Tap again to deactivate early and preserve remaining energy",
          "A wrong answer depletes all energy immediately",
          "Disabled once your opponent finishes the race",
        ],
      },
      {
        id: "active-aero",
        title: "Active Aero",
        description: "Engage AERO in designated zones for a 2× sector boost per correct answer during a Grand Prix weekend.",
        details: [
          "Grand Prix Practice — one zone per 10 questions (three zones in the 30-question session)",
          "Qualifying and Race Day — five zones (at 15%, 30%, 50%, 70%, 85% of race distance)",
          "Each zone lasts for 3 questions",
          "A wrong answer while AERO is active deactivates it",
        ],
      },
    ],
  },
  {
    id: "chapter-3",
    numeral: "III",
    title: "Race Formats",
    articles: [
      {
        id: "daily-gp",
        title: "Track of the Day",
        description: `Start a ${DAILY_RACE_LENGTH}-lap race from the Paddock. The track and math operation change at local midnight.`,
        details: [
          "The level is fixed: F2 for Junior, Pro for adults. Everyone on the same date and level gets the same questions in the same order.",
          "No power-ups or extra questions. Team Radio can still show the answer after two misses if you turn it on.",
          "Race again to beat today's best. Only your highest score is saved for that date and driver on this device. It never goes to a public leaderboard.",
          "Finishing counts toward your streak and fact mastery. Finish on five different days to earn Daily 5.",
        ],
      },
      {
        id: "race-now",
        title: "Quick Race",
        description: `Open ${CURRENT_SEASON} Season in the Paddock and choose Quick Race to race the bot for ${RACE_LENGTH} laps on ${featuredTrack}.`,
        details: [
          "Always Addition, even when Track of the Day uses a different operation.",
          "Junior starts at Karting and adjusts as you race. Pro keeps the harder questions all race.",
          "No power-ups — pure racing",
        ],
      },
      {
        id: "grand-prix",
        title: "Grand Prix",
        description: `Open ${CURRENT_SEASON} Season in the Paddock and choose a round on the Season Map for a full race weekend.`,
        details: [
          "Open to everyone — Driving School sharpens your maths first, but it is not required",
          "Select your math operation, then progress through Practice, Qualifying, and Race Day",
          "Practice (30 questions) — Junior adjusts as you go. The Pro level is fixed for the whole weekend.",
          "Qualifying (20 questions) — difficulty locks at the level reached in Practice and determines pole position",
          `Race Day (the circuit's full race distance — from ${shortestRace.laps} laps at the ${shortestRace.circuit} to ${longestRace.laps} at the ${longestRace.circuit}) — uses the Practice lock; pole position grants a 2-sector head start on your first correct answer`,
          "Finish Race Day to win the weekend's trophy — bronze for finishing, silver for beating the bot, gold for pole and the win",
          "On iPad the whole weekend runs in landscape — hold the iPad sideways when the lights are about to start",
          "Power-ups (OVERTAKE and AERO) are on for Practice, Qualifying, and Race Day",
        ],
      },
      {
        id: "free-practice",
        title: "Free Practice",
        description: "Free Practice is available to everyone — no purchase required. Select any math operation and a session of 25, 50, or 100 laps.",
        details: [
          `Track — starts on ${featuredTrack}. Use the arrows beside the map to choose any circuit of the season.`,
          "Adaptive (Junior default) — difficulty adjusts from your speed and accuracy (starts at Karting, stops at F1).",
          "Locked — pick Karting / F3 / F2 / F1 / Pro; level stays fixed for the session (no promotion or demotion).",
          "No penalties — wrong answers don't count against you.",
          "ALL PURPLE — complete a full circuit tour with every sector purple and the level label temporarily shows ALL PURPLE.",
          "Complete a full Free Practice tour with every sector purple to earn the All Purple badge in Trophies.",
          "Your mission — only a full 100-lap session submits your score to the Leaderboard; 25- and 50-lap sessions are for practice.",
          "On iPad, Free Practice runs in landscape like the rest of Race Weekend.",
          "BOX — click to exit to the pits and log your current stint. Go back to the track to start a new one.",
          "~(questions / time) × accuracy × difficulty multiplier × 1000 (max 100,000)",
        ],
        table: {
          title: "Difficulty multipliers",
          headers: ["Level", "Multiplier"],
          rows: [
            ["Karting", "1.0×"],
            ["F3", "1.5×"],
            ["F2", "2.0×"],
            ["F1", "3.0×"],
            ["Pro", "4.0×"],
          ],
        },
      },
      {
        id: "lane-racer",
        title: LANE_RACER_NAME,
        description: "Steer into the lane with the correct answer. Start from the Paddock or Sector 03 in Driving School.",
        details: [
          "Beat the instructor from either starting point to pass Sector 03.",
          `Choose track, team, operation and level before you start. The first track shown is ${featuredTrack}.`,
          "Level — Adaptive (Karting→F1) or Locked Karting / F3 / F2 / F1 / Pro; Adaptive adjusts during the race, Locked stays fixed",
          "Car speed scales with level (Karting slowest → F1 fastest); Pro uses F1 speed. Adaptive applies speed changes on the next question after a promote/demote",
          "Chase Cam — optional 3D chase view",
          "Finish the race to see your time and score",
        ],
      },
      /* Deploy/Harvest regulation — archived, re-enable later */
    ],
  },
  {
    id: "chapter-4",
    numeral: "IV",
    title: "Competition",
    articles: [
      {
        id: "championship",
        title: `${CURRENT_SEASON} Championship`,
        description: `Open ${CURRENT_SEASON} Season, then Championship to see how you rank against the other drivers. Your best trophy from each round earns points.`,
        details: [
          `Bronze — finish Race Day for ${points.bronze} points.`,
          `Silver — beat the bot for ${points.silver} points.`,
          `Gold — take pole and win for ${points.gold} points.`,
          "Replay a weekend to upgrade your trophy. Only your best result counts, so you never lose points.",
          "Regional Cups — finish every round in the Americas, Europe, the Middle East or Asia-Pacific to win that region's cup.",
          `Complete all ${SEASON_CALENDAR.length} rounds to earn the season badge. Quick Race, Track of the Day and Free Practice don't give Championship points.`,
        ],
      },
      {
        id: "multiplayer",
        title: "Multiplayer",
        description: "Race 1v1 against another player using 4-digit room codes.",
        details: [
          "Host creates a room and shares the code",
          "Guest joins with the code",
          "Host picks the track and math operation — both players race the same set of questions",
          "Host sets Adaptive (caps at F1) or Locked Karting / F3 / F2 / F1 / Pro for the room — one shared difficulty track",
          "Guest must tap Ready before the host can start; host difficulty changes clear Ready",
          "Real-time progress visible during the race",
          "Host can toggle power-ups on or off before starting",
          "Winner is determined by fewer mistakes, then by faster time",
        ],
      },
      {
        id: "leaderboard",
        title: "Leaderboard",
        description: "Three public boards — Free Practice, Grand Prix and Quick Race. One best per Grand Prix per operation. Mixed operations are never ranked together.",
        details: [
          "#Free Practice",
          "Complete 100 laps to submit — each circuit has its own board",
          "25-lap and 50-lap sessions do not post",
          "Every finished session — 25, 50 or 100 laps — still saves a personal best on your device",
          "One best per Grand Prix per operation — a higher score replaces, a worse one does not",
          "#Grand Prix",
          "Finish Race Day to submit — Practice and Qualifying do not",
          "Practice and Qualifying save a personal best on your device",
          "One best per Grand Prix per operation",
          "Each row names the circuit",
          "Pole multiplies the Race Day score by 1.25",
          "#Quick Race",
          "Every finished Quick Race posts — a DNF does not",
          "Always Addition, so one best per Grand Prix circuit",
          "Beat the bot for a P1 badge — same score formula, no bonus",
          "#How you are ranked",
          "Score is pace × accuracy × series factor, capped at 100,000",
          "Karting 1.0× · F3 1.5× · F2 2.0× · F1 3.0× · Pro 4.0×",
          "Open one operation at a time — Addition and Multiplication do not share a list",
          `Track of the Day and ${LANE_RACER_NAME} are not on the public boards`,
        ],
      },
    ],
  },
  {
    id: "chapter-5",
    numeral: "V",
    title: "Reference",
    articles: [
      {
        id: "garage",
        title: "Garage",
        description: "Your dashboard for settings, stats, and navigation. Tap buttons to toggle settings — green icon means active.",
        details: [
          "Sound — toggle game audio",
          "Trophies — Grand Prix trophies, daily streak, badges and fact growth",
          "Racer Log — career totals, recent times, history by series and a shortcut to Badges in Trophies",
          "Leaderboard — Free Practice, Grand Prix and Quick Race standings",
          "Regulations — rules and guide (this page)",
          "Strategy — math reference guide with tips for each operation",
          "Reset — clears the selected driver's progress only (requires confirmation)",
        ],
      },
      {
        id: "trophies",
        title: "Trophies",
        description: "Your trophy cabinet, under TROPHIES in the Garage: the daily streak, this season's Grand Prix trophies, badges and the facts you've mastered.",
        details: [
          "Grand Prix trophies — finish Race Day for bronze, beat the bot for silver, take pole and the win for gold; one per weekend, and a trophy is never downgraded",
          `Daily streak — finish a race, including ${LANE_RACER_NAME}, or clear a flashcard stage to count the day. A DNF doesn't count.`,
          "Streak colours — orange to start, bronze at 7 days, silver at 14, gold at 30, purple at 100; the dots show this week of your streak, day 1 on the left",
          "Pit stops — every 7 days earns one (hold 2); after missed days they cover all of them or none, and a streak they can't cover starts again (you keep your pit stops)",
          "Badges — look for Daily 5, Regional Cup, the season badge and Pro Winner alongside your school, race, streak and math milestones.",
          "Fact growth — every fact you answer in a race is tracked; after three quick, correct answers (not ones the team radio gave you) it counts as mastered, and the finish screen tells you when you get faster",
          "New rewards show as a count on the Garage card until you open Trophies",
        ],
      },
      {
        id: "driving-school",
        title: "Driving School",
        description: `Open Driving School in the Paddock to practise with Flashcards, Reaction Test and ${LANE_RACER_NAME}. Graduate to earn your Superlicence.`,
        details: [
          "Flashcards — 10 gated stages: Addition (to 10, to 20), Subtraction (to 10, to 20), Multiplication (to 5, 8, 10), Division (to 5, 8, 10)",
          "Each stage is a 20-card deck — answer correctly within 1.5× the bot's expected time for purple; correct but slower is green; wrong is red, and the card then shows the right answer for you to type before you move on (unless the team radio is off)",
          "A stage is cleared with 15 purple cards out of 20 and no reds — greens are allowed. Cards that aren't purple return for another lap, and purples stay purple, so keep going and you get there",
          "Clearing a stage unlocks the next; progress is saved on your device",
          `Licence path — clear every flashcard stage, beat the Reaction Test target and win in ${LANE_RACER_NAME} to graduate`,
          "Graduating earns the Superlicence badge in your Trophy Cabinet",
        ],
      },
      {
        id: "reaction-test",
        title: "Reaction Test",
        description: "Test your reflexes with an F1-style 5-light start sequence.",
        details: [
          "Wait for the lights to go out, then tap as fast as you can",
          "Tapping before the green light is a jump start (disqualified)",
          "Perfect (under 0.2s), Excellent (under 0.3s), Good (under 0.4s), Average (under 0.5s), Slow (over 0.5s)",
          `Licence target — a best time under ${(REACTION_LICENCE_MS / 1000).toFixed(2)}s counts toward your Superlicence`,
        ],
      },
      {
        id: "strategy-guide",
        title: "Strategy Guide",
        description: "A math reference guide with tabs for each operation.",
        details: [
          "Addition — number bonds and strategies",
          "Subtraction — counting up and rounding techniques",
          "Multiplication — interactive times table",
          "Division — fact families and inverse relationships",
          "Variables — solving for unknowns with balance method",
        ],
      },
    ],
  },
];

function renderArticleContent(article: Article) {
  return (
    <>
      <p className="text-sm md:text-base leading-relaxed text-white/80 mb-3">
        {article.description}
      </p>

      {article.richDetails && (
        <div className="text-white/60 text-sm md:text-base space-y-1.5 mb-2">
          {article.richDetails.map((item, i) => (
            <p key={i}>
              <span className={item.color}>{item.label}</span> — {item.text}
            </p>
          ))}
        </div>
      )}

      {article.details.length > 0 && (
        <div className="text-white/60 text-sm md:text-base space-y-2">
          {article.details.map((detail, i) => {
            if (detail.startsWith("#")) {
              return (
                <p key={i} className="font-bold text-white text-xs uppercase tracking-wider mt-4 first:mt-0">
                  {detail.slice(1)}
                </p>
              );
            }
            if (detail.startsWith("~")) {
              return (
                <div key={i} className="bg-white/5 rounded-md px-3 py-2 font-mono text-xs md:text-sm text-white/60 text-center my-1">
                  {detail.slice(1)}
                </div>
              );
            }
            const parts = detail.split(" — ");
            if (parts.length >= 2) {
              return (
                <p key={i}>
                  <span className="font-bold text-white">{parts[0]}</span>
                  {" — "}{parts.slice(1).join(" — ")}
                </p>
              );
            }
            return <p key={i}>{detail}</p>;
          })}
        </div>
      )}

      {article.table && (
        <div className="mt-3">
          <p className="text-white text-sm md:text-base font-bold mb-1">{article.table.title}</p>
          <table className="w-full text-sm md:text-base border-collapse">
            <thead>
              <tr className="text-left bg-white/5">
                {article.table.headers.map((h, i) => (
                  <th key={i} className="font-normal text-white/60 text-[10px] uppercase tracking-wider border-b border-white/10 px-3 py-1.5">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {article.table.rows.map((row, i) => (
                <tr key={i} className="text-white/60">
                  <td className="font-bold text-white border-b border-white/5 px-3 py-1.5">{row[0]}</td>
                  <td className="font-mono border-b border-white/5 px-3 py-1.5">{row[1]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function Regulations() {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollToChapter = (id: string) => {
    const el = document.getElementById(id);
    if (el && scrollRef.current) {
      const container = scrollRef.current;
      const top = el.offsetTop - container.offsetTop - 16;
      container.scrollTo({ top, behavior: "smooth" });
    }
  };

  let articleNum = 0;

  return (
    <GameLayout lockViewport backHref="/garage" darkBackground menuFrame>
      {/* Fixed Title Block */}
      <div className="shrink-0 px-6 md:px-10 pt-6 pb-4 text-center">
        <h1
          className="text-xl md:text-2xl font-bold tracking-[0.25em] uppercase text-white"
          style={{ fontFamily: "Oxanium, sans-serif" }}
        >
          Technical Regulations
        </h1>
        <p
          className="text-xs tracking-widest uppercase text-white/60 mt-1"
          style={{ fontFamily: "Oxanium, sans-serif" }}
        >
          {CURRENT_SEASON} Season
        </p>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 md:px-10 pb-20">
        <div className="max-w-2xl md:max-w-4xl mx-auto">

          {/* Table of Contents */}
          <div className="mb-8 space-y-1.5">
            {chapters.map((chapter) => (
              <button
                key={chapter.id}
                onClick={() => scrollToChapter(chapter.id)}
                className="block w-full text-left text-xs tracking-wider uppercase text-white/60 active:text-white transition-colors py-1 web-hover-text"
                style={{ fontFamily: "Oxanium, sans-serif" }}
              >
                {chapter.numeral}. {chapter.title}
              </button>
            ))}
          </div>

          {/* Chapters */}
          {chapters.map((chapter) => (
            <div key={chapter.id} id={chapter.id} className="mt-10 first:mt-0">
              {/* Chapter Heading */}
              <div className="pt-6 mb-4">
                <p
                  className="text-[10px] tracking-[0.3em] uppercase text-white/50"
                  style={{ fontFamily: "Oxanium, sans-serif" }}
                >
                  Chapter {chapter.numeral}
                </p>
                <p
                  className="text-lg md:text-xl tracking-widest uppercase font-bold text-white"
                  style={{ fontFamily: "Oxanium, sans-serif" }}
                >
                  {chapter.title}
                </p>
              </div>

              {/* Articles */}
              <div className="">
                {chapter.articles.map((article) => {
                  articleNum++;
                  const currentNum = articleNum;
                  const isOpen = expandedId === article.id;

                  return (
                    <div key={article.id} className="py-4">
                      <div
                        onClick={() => setExpandedId(isOpen ? null : article.id)}
                        className="cursor-pointer active:opacity-60 transition-opacity web-hover-fade"
                      >
                        <span
                          className="text-xs md:text-sm tracking-wider uppercase"
                          style={{ fontFamily: "Oxanium, sans-serif" }}
                        >
                          <span className="text-white/50">Art. {currentNum}</span>
                          <span className="text-white/20 mx-1.5">—</span>
                          <span className="text-white">{article.title}</span>
                        </span>
                      </div>

                      <AnimatePresence>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2, ease: "easeInOut" }}
                            className="overflow-hidden"
                          >
                            <div className="mt-3">
                              {renderArticleContent(article)}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

        </div>
      </div>

    </GameLayout>
  );
}
