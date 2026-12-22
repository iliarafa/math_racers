import type { FinishMode, SectorColor } from "./raceReport";

export type RaceMode = FinishMode | "multiplayer";
export type Feedback = "idle" | "correct" | "incorrect";
export type Sector = { sectorColor: SectorColor; isBonus?: boolean };

/** The result lands before the next question. Keep the lap and colour with the
 * equation being graded, even on a two-sector gain or an advancing wrong answer. */
export function displayedLap(results: readonly Sector[], feedback: Feedback, advanceOnMiss = false) {
  const advanced = feedback === "correct" || (feedback === "incorrect" && advanceOnMiss);
  const last = results.length - 1;
  const index = advanced ? last - (results[last]?.isBonus ? 1 : 0) : results.length;
  return {
    lap: index + 1,
    purple: feedback === "correct" && results[index]?.sectorColor === "purple",
  };
}

/** Live order follows the server's mistakes-first rule. Until the finish times
 * are known, distance separates equally clean drivers. Never invent a leader. */
export function livePositions(progress: number, mistakes: number, rivalProgress: number, rivalMistakes: number) {
  const lead = rivalMistakes - mistakes || progress - rivalProgress;
  return lead > 0 ? ["P1", "P2"] : lead < 0 ? ["P2", "P1"] : ["=", "="];
}
