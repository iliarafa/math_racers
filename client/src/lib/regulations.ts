import { CHAMPIONSHIP_POINTS_BY_TIER as points } from "./championship";
import { DAILY_RACE_LENGTH } from "./dailyChallenge";
import { MAX_PIT_STOPS, PIT_STOP_EVERY } from "./dailyStreak";
import { CARDS_PER_STAGE, DRIVING_SCHOOL_STAGES, PURPLE_MAJORITY, PURPLE_TIME_FACTOR } from "./drivingSchool";
import { REACTION_LICENCE_MS } from "./drivingSchoolLicence";
import { GRAND_PRIX_PRACTICE_LENGTH, RACE_LENGTH } from "./gameLogic";
import { DRIVER_STANDINGS, LANE_RACER_NAME, TRACK_OF_THE_DAY } from "./modeNames";
import { DEFAULT_QUICK_RACE_LAPS, QUICK_RACE_LAPS } from "./quickRace";
import { CURRENT_ROUND, CURRENT_SEASON, MAP_REGIONS, SEASON_CALENDAR } from "./seasonCalendar";

export const categories = {
  Racing: ["profiles", "basics", "limits", "sectors", "overtake", "aero"],
  Modes: ["daily", "quick-race", "grand-prix", "free-practice", "simulator", "multiplayer"],
  Guide: ["standings", "leaderboard", "trophies", "school", "reaction", "strategy", "garage"],
} as const;

export type Category = keyof typeof categories;
export type Topic = (typeof categories)[Category][number];

interface Rule {
  title: string;
  caption: string;
  metric: string;
  question: string;
  steps: [title: string, text: string][];
  related: Topic | "scores";
}

const featured = CURRENT_ROUND === null ? "the track of the day" : "this week’s circuit";
const distances = SEASON_CALENDAR.flatMap(round =>
  round.weekend ? [{ laps: round.weekend.simLapCount, name: round.name[0] + round.name.slice(1).toLowerCase() }] : []
).sort((a, b) => a.laps - b.laps);
const shortest = distances[0];
const longest = distances[distances.length - 1];
const reactionTarget = (REACTION_LICENCE_MS / 1000).toFixed(2);
const [short, normal, long] = QUICK_RACE_LAPS;

export const multipliers = [
  ["Karting", "1.0×"], ["F3", "1.5×"], ["F2", "2.0×"], ["F1", "3.0×"], ["Pro", "4.0×"],
] as const;

export const rules: Record<Topic, Rule> = {
  profiles: {
    title: "Driver profiles", caption: "Separate saves", metric: "Junior / Pro",
    question: "Which driver should I choose?",
    steps: [
      ["Junior", "Start with smaller numbers. Team Radio is on to help with tricky questions."],
      ["Pro", "Try bigger numbers and two-step equations. Team Radio starts off."],
      ["Switch anytime", "Choose a driver in the Paddock or Garage. Each keeps their own trophies, school progress, streak, scores and mastered facts. Sound is shared."],
    ],
    related: "garage",
  },
  basics: {
    title: "Race basics", caption: "Per correct answer", metric: "1 lap",
    question: "How do I move forward?",
    steps: [
      ["Get the answer right", "Each correct answer takes you one lap further. Power-ups can double your progress in a Grand Prix."],
      ["Choose your maths", "Pick addition, subtraction, multiplication, division or variables in setup."],
      ["Choose a level", "Adaptive adjusts from Karting up to F1 as you race. Pick a series to stay at that level, including Pro."],
      ["Number ranges", "Expect about 1–10 in Karting, 1–20 in F3, 5–30 in F2 and 10–50 in F1. Times tables go up to 5, 8, 10 and 12."],
    ],
    related: "sectors",
  },
  limits: {
    title: "Track limits", caption: "Per race question", metric: "4 tries",
    question: "What if I get it wrong?",
    steps: [
      ["First miss", "Your answer turns red. Try the same question again."],
      ["Second miss", "Team Radio shows the answer. Type it when the keys unlock. Expect a repeat in three questions, except on Track of the Day."],
      ["Fourth miss", "Four wrong tries on the same race question end your race with a DNF."],
      ["Practice", "Retries are unlimited. Switch Team Radio on or off in the Garage."],
    ],
    related: "garage",
  },
  sectors: {
    title: "Sectors", caption: "Reading your pace", metric: "4 colours",
    question: "What do the sector colours mean?",
    steps: [
      ["Purple", "You set the fastest time for that sector. In practice, you beat half the target time."],
      ["Green", "You finished within 1.5 times the fastest sector time. In practice, you beat the target time."],
      ["Yellow", "You got the answer right but took longer than the green target."],
      ["Red", "You needed another try on this race question."],
    ],
    related: "basics",
  },
  overtake: {
    title: "Overtake", caption: "Double your progress", metric: "2×",
    question: "When can I use Overtake?",
    steps: [
      ["Build energy", "Correct answers charge the meter. Faster answers earn more. Solo power-ups are Grand Prix only."],
      ["Close the gap", "Get within two sectors behind your rival before they finish. In Grand Prix Practice, you can use it anytime."],
      ["Make the pass", "Tap for harder questions and double progress. A full charge lasts five seconds."],
      ["Save energy", "Tap again to stop early. A wrong answer empties the meter."],
    ],
    related: "aero",
  },
  aero: {
    title: "Active Aero", caption: "Per boost zone", metric: "3 questions",
    question: "How do Aero zones work?",
    steps: [
      ["Enter the zone", "Tap AERO in a marked zone during a Grand Prix weekend. Each correct answer gives double progress."],
      ["Keep it going", "A zone lasts three questions. A wrong answer switches Aero off."],
      ["Watch the distance", "Grand Prix Practice has three zones. Qualifying and Race Day have five, at 15%, 30%, 50%, 70% and 85% of the distance."],
    ],
    related: "overtake",
  },
  daily: {
    title: TRACK_OF_THE_DAY, caption: "Changes at midnight", metric: `${DAILY_RACE_LENGTH} laps`,
    question: "What changes each day?",
    steps: [
      ["New challenge", "Start in the Paddock. The circuit and maths change at local midnight. Junior races at F2 and Pro stays at Pro."],
      ["Same questions", "Everyone at your level gets the same questions in order. Team Radio can help after two misses. No repeats or power-ups."],
      ["Your best today", "Replay to beat your best. Scores stay on this device."],
      ["Daily 5", "Build your streak and fact mastery. Finish on five days to earn Daily 5."],
    ],
    related: "quick-race",
  },
  "quick-race": {
    title: "Quick Race", caption: "Race the bot", metric: `${QUICK_RACE_LAPS.join(" / ")} laps`,
    question: "How do I set up a Quick Race?",
    steps: [
      ["Pick a circuit", `Choose Quick Race in ${CURRENT_SEASON} Season. Start on ${featured} or use the arrows to change track.`],
      ["Choose maths and level", "Pick an operation. Adaptive starts at Karting. Pick a series from Karting to Pro for a fixed level."],
      ["Set the distance", `Choose ${short}, ${normal} or ${long} laps. The default is ${DEFAULT_QUICK_RACE_LAPS}. Race the bot without power-ups.`],
      ["Beat your best", "Each circuit, maths type and distance has its own leaderboard. Race Again keeps your setup."],
    ],
    related: "daily",
  },
  "grand-prix": {
    title: "Grand Prix", caption: "A full race weekend", metric: "3 sessions",
    question: "How does a race weekend work?",
    steps: [
      ["Pick a round", "Choose a weekend on the Season Map, then pick your maths. On iPad, race in landscape."],
      [`Practice · ${GRAND_PRIX_PRACTICE_LENGTH} questions`, "Junior adapts as you answer. Pro stays fixed all weekend."],
      [`Qualifying · ${RACE_LENGTH} questions`, "Your level locks after Practice. Beat the bot in Qualifying to earn pole position."],
      ["Race Day · Full distance", `Distances range from ${shortest.laps} laps at ${shortest.name} to ${longest.laps} at ${longest.name}. Pole doubles your first lap gain. Finish to earn a trophy.`],
    ],
    related: "standings",
  },
  "free-practice": {
    title: "Free Practice", caption: "Pick a track and level", metric: "25–100 laps",
    question: "Which sessions count?",
    steps: [
      ["25 or 50 laps", "Practise at your own pace. Pick a circuit, maths and an adaptive or fixed level. Short sessions save a personal best on your device."],
      ["100 laps", "Finish the full session to post your score to the public leaderboard."],
      ["No penalties", "Keep trying until you get it right. Turn every sector purple on one tour to earn the All Purple badge."],
      ["Box", "Return to the pits to log your stint. Go back out to begin another. On iPad, drive in landscape."],
    ],
    related: "scores",
  },
  simulator: {
    title: LANE_RACER_NAME, caption: "Steer to the answer", metric: "Chase Cam",
    question: "How do I pass Sector 03?",
    steps: [
      ["Choose your setup", "Pick a circuit, team, maths and level. Turn on Chase Cam for a 3D view."],
      ["Choose your lane", "Steer into the lane with the right answer. Speed increases from Karting to F1. Pro uses F1 speed. Adaptive changes speed on the next question."],
      ["Beat the instructor", "Start in the Paddock or Driving School. A win from either place passes Sector 03. Finish to see your time and score."],
    ],
    related: "school",
  },
  multiplayer: {
    title: "Multiplayer", caption: "Race a friend", metric: "1 vs 1",
    question: "How do we race together?",
    steps: [
      ["Set the rules", "The host picks the circuit, maths, adaptive or fixed level and power-ups. Both drivers get the same questions."],
      ["Share the room code", "Give your friend the six-character code. Both drivers get temporary racing names."],
      ["Find a rival", "When available, match with a driver near your level for 20 laps of addition. The lights start automatically."],
      ["Ready up", "The guest taps Ready before the host starts. Changing the setup clears Ready."],
      ["Decide the winner", "Leaving early counts as a DNF. If both drivers finish, fewer mistakes wins. Time breaks a tie."],
    ],
    related: "limits",
  },
  standings: {
    title: DRIVER_STANDINGS, caption: "Championship", metric: `${MAP_REGIONS.length} cups`,
    question: "How do I earn Championship points?",
    steps: [
      [`Bronze · ${points.bronze} pts`, "Finish Race Day. Only Grand Prix weekends count towards the Championship."],
      [`Silver · ${points.silver} pts`, "Beat the bot on Race Day."],
      [`Gold · ${points.gold} pts`, "Take pole and win. Replay a weekend to upgrade your trophy. Only your best trophy per round counts."],
      ["Regional Cups", `Finish every round in a region to win its cup. Complete all ${SEASON_CALENDAR.length} for the season badge. Check your rank in the Season menu.`],
    ],
    related: "trophies",
  },
  leaderboard: {
    title: "Leaderboard", caption: "Which scores count", metric: "3 modes",
    question: "Which races post a score?",
    steps: [
      ["Free Practice", "Finish all 100 laps. Shorter sessions save a personal best on your device."],
      ["Grand Prix", "Finish Race Day. Pole multiplies your score by 1.25. Practice and Qualifying save local bests."],
      ["Quick Race", `Every finish counts. Each lap count has its own board. Beating the bot adds a win to your result without changing your score.`],
      ["Rankings", "Each circuit and maths type has its own list. Only a higher score replaces your best. A DNF never posts."],
    ],
    related: "scores",
  },
  trophies: {
    title: "Trophies", caption: "Badges and fact growth", metric: "Streaks",
    question: "How do I keep my streak?",
    steps: [
      ["Race today", `Finish a race, including ${LANE_RACER_NAME}, or clear a flashcard stage. A DNF doesn’t count.`],
      ["Watch your streak", "Your streak starts orange. It turns bronze at 7 days, silver at 14, gold at 30 and purple at 100."],
      ["Earn pit stops", `Earn one every ${PIT_STOP_EVERY} days, up to ${MAX_PIT_STOPS}. If you can’t cover every missed day, your streak restarts and you keep your stops.`],
      ["Master a fact", "Answer the same fact quickly and correctly three times without Team Radio. Open Growth in Trophies to check your progress."],
    ],
    related: "standings",
  },
  school: {
    title: "Driving School", caption: "Earn a Superlicence", metric: "3 sectors",
    question: "How do I earn my Superlicence?",
    steps: [
      ["Flashcards", `Clear all ${DRIVING_SCHOOL_STAGES.length} stages in order. Each needs at least ${PURPLE_MAJORITY} purple cards out of ${CARDS_PER_STAGE} and no reds. Your progress is saved.`],
      ["Card colours", `Answer within ${PURPLE_TIME_FACTOR}× the target time for purple. Slower answers turn green and mistakes turn red. Only green and red cards return.`],
      ["Reaction Test", `Launch in under ${reactionTarget} seconds after the lights go out.`],
      [LANE_RACER_NAME, "Win to graduate. See your badge in Trophies. Grand Prix is open to everyone."],
    ],
    related: "reaction",
  },
  reaction: {
    title: "Reaction Test", caption: "Licence target", metric: `< ${reactionTarget} s`,
    question: "When should I launch?",
    steps: [
      ["Watch the lights", "Wait for all five lights to come on. Tap early and you jump the start."],
      ["Lights out", `Tap as soon as the lights go out. Your best time must be under ${reactionTarget} seconds to pass this sector.`],
      ["Read your time", "Perfect takes less than 0.20 s, Excellent less than 0.30 s and Good less than 0.40 s. From 0.40 s you get Average and from 0.50 s you get Slow."],
    ],
    related: "school",
  },
  strategy: {
    title: "Strategy", caption: "Worked examples", metric: "5 topics",
    question: "Where can I practise the maths?",
    steps: [
      ["Addition and subtraction", "Open Strategy in the Garage. Explore number pairs and learn how to count up or round to the nearest ten."],
      ["Multiplication and division", "Pick a product on the times table or explore a fact family. Tap See the steps to follow the method."],
      ["Variables", "Choose an equation and use the opposite operation to find x."],
    ],
    related: "school",
  },
  garage: {
    title: "Garage", caption: "Driver settings", metric: "Team Radio",
    question: "What can I change here?",
    steps: [
      ["Sound", "Turn game audio on or off for both drivers."],
      ["Team Radio", `Get help after two misses or on a red flashcard. Each driver has a separate setting. Radio stays off in ${LANE_RACER_NAME} and Multiplayer.`],
      ["Racer Log", "Look up recent times, career totals and history by series. Open Trophies for badges, streaks and fact growth."],
      ["Reset", "Check the driver you’ve selected before confirming. Only that driver’s progress will be cleared."],
    ],
    related: "profiles",
  },
};
