import { z } from "zod";
import { RACE_LENGTH, SIM_LAP_COUNTS } from "@shared/raceRules";

export const setupSchema = z.object({
  circuitId: z.string().refine(id => Object.hasOwn(SIM_LAP_COUNTS, id) && id !== "bahrain"),
  raceLength: z.number().int(),
  operation: z.enum(["Addition", "Subtraction", "Multiplication", "Division", "Variables"]),
  difficultyMode: z.enum(["adaptive", "locked"]),
  lockedDifficulty: z.enum(["beginner", "easy", "medium", "hard", "pro"]),
  powerUpsEnabled: z.boolean(),
}).strict().refine(s => s.raceLength === RACE_LENGTH || s.raceLength === SIM_LAP_COUNTS[s.circuitId]);
