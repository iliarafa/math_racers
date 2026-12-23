import { calculateEnergyHarvest, generateQuestion, getHarderDifficulty, initDynamicDifficulty,
  updateDynamicDifficulty, type Question, type Difficulty } from "@shared/mathEngine";
import { DNF_TIME, multiplayerWinner, type MultiplayerSetup, type RaceState, type Seat,
  type Timing, type MultiplayerResult } from "@shared/multiplayer";
import { RACE_LENGTH, getAeroZones, getCurrentAeroZone } from "@shared/raceRules";

export const other = (seat: Seat): Seat => seat === "host" ? "guest" : "host";

function driver(start: number) {
  return {
    timing: { sectors: [], mistakes: 0, finish: null } as Timing,
    slot: 0, id: 1, since: start, retry: false, penalty: 0,
    energy: 0, boostUntil: 0, harder: null as Question | null,
    aero: false, used: new Set<number>(),
  };
}
type Driver = ReturnType<typeof driver>;

/** Only the server holds the answers, grading clock, and power-up eligibility. */
export class MultiplayerRace {
  private readonly drivers: Record<Seat, Driver>;
  private readonly bank: Question[] = [];
  private readonly best = new Map<number, { ms: number; seat: Seat }>();
  private readonly zones: number[];
  private readonly realism: boolean;
  private difficulty;
  result: MultiplayerResult | null = null;

  constructor(readonly setup: MultiplayerSetup, readonly start: number) {
    this.drivers = { host: driver(start), guest: driver(start) };
    this.realism = setup.raceLength !== RACE_LENGTH;
    this.zones = setup.powerUpsEnabled ? getAeroZones(setup.raceLength, this.realism) : [];
    this.difficulty = initDynamicDifficulty(setup.difficultyMode === "locked" ? setup.lockedDifficulty : "beginner");
    this.bank.push(this.generate(this.difficulty.currentDifficulty));
  }

  private generate(level: Difficulty, prev?: string) {
    return generateQuestion(this.setup.circuitId, level, false, 0, prev, this.setup.operation);
  }

  private zone(d: Driver) {
    const zone = getCurrentAeroZone(d.timing.sectors.length, this.zones);
    return zone !== undefined && !d.used.has(zone) ? zone : undefined;
  }

  private energy(d: Driver, now: number) {
    return d.boostUntil ? Math.max(0, Math.ceil((d.boostUntil - now) / 50)) : d.energy;
  }

  private endBoost(d: Driver, now: number, drain = false) {
    if (!d.boostUntil) return;
    d.energy = drain ? 0 : this.energy(d, now);
    d.boostUntil = 0;
    d.harder = null;
    d.id++;
  }

  expireBoost(seat: Seat, now: number) {
    const d = this.drivers[seat];
    if (!d.boostUntil || now < d.boostUntil) return false;
    this.endBoost(d, now);
    return true;
  }

  power(seat: Seat, type: "aero" | "overtake", now: number) {
    const d = this.drivers[seat];
    if (!this.setup.powerUpsEnabled || d.timing.finish !== null || now < d.since) return;
    if (type === "aero") {
      const zone = this.zone(d);
      if (zone === undefined || d.aero) return;
      d.used.add(zone);
      d.aero = true;
    } else if (d.boostUntil) {
      this.endBoost(d, now);
    } else {
      const gap = this.drivers[other(seat)].timing.sectors.length - d.timing.sectors.length;
      if (!d.energy || gap < 0 || gap > 2) return;
      d.boostUntil = now + d.energy * 50;
      d.harder = this.generate(getHarderDifficulty(this.difficulty.currentDifficulty), this.bank[d.slot].display);
      d.id++;
    }
  }

  retire(seat: Seat) {
    this.drivers[seat].timing.finish ??= DNF_TIME;
    this.classify();
  }

  private classify() {
    const h = this.drivers.host.timing, g = this.drivers.guest.timing;
    if (h.finish === null || g.finish === null || this.result) return;
    this.result = {
      winnerId: multiplayerWinner({ time: h.finish, mistakes: h.mistakes }, { time: g.finish, mistakes: g.mistakes }),
      hostFinishTime: h.finish, guestFinishTime: g.finish, hostMistakes: h.mistakes, guestMistakes: g.mistakes,
    };
  }

  answer(seat: Seat, id: number, value: number, now: number): RaceState["grade"] {
    const d = this.drivers[seat];
    this.expireBoost(seat, now);
    if (d.timing.finish !== null || now < d.since || id !== d.id) return;
    const { sectors } = d.timing;
    const correct = value === (d.harder ?? this.bank[d.slot]).answer;
    const ms = Math.max(1, now - d.since);
    const boosted = d.aero || !!d.boostUntil;
    let penalty = 0;
    if (correct) {
      const index = sectors.length;
      const best = this.best.get(index);
      const fastest = !best || ms < best.ms;
      const sectorColor = d.retry ? "red" : fastest ? "purple" : ms <= best.ms * 1.5 ? "green" : "yellow";
      if (sectorColor === "purple") {
        this.best.set(index, { ms, seat });
        const prior = this.drivers[other(seat)].timing.sectors;
        if (prior[index]?.sectorColor === "purple") {
          prior[index].sectorColor = "green";
          if (prior[index + 1]?.isBonus) prior[index + 1].sectorColor = "green";
        }
      }
      sectors.push({ sectorColor });
      if (boosted && sectors.length < this.setup.raceLength) sectors.push({ sectorColor, isBonus: true });
      if (this.setup.powerUpsEnabled && !d.boostUntil) {
        d.energy = Math.min(100, d.energy + calculateEnergyHarvest(ms, this.difficulty.currentDifficulty, this.setup.operation));
      }
    } else {
      const mistakes = ++d.timing.mistakes;
      this.endBoost(d, now, true);
      if (!this.realism) sectors.push({ sectorColor: "red" });
      else if (mistakes > Math.floor(this.setup.raceLength / 2)) d.timing.finish = DNF_TIME;
      else if (mistakes >= 4) penalty = mistakes % 2 === 0 ? 5000 : 10000;
    }
    d.aero = false;
    d.penalty += penalty;
    d.retry = !correct && this.realism;
    d.id++;
    if (this.setup.difficultyMode === "adaptive") {
      this.difficulty = updateDynamicDifficulty(this.difficulty, correct, ms, this.setup.operation, false, "hard");
    }
    if (sectors.length >= this.setup.raceLength) {
      const time = now - this.start + d.penalty;
      d.timing.finish = time === DNF_TIME ? time + 1 : time;
    }
    if (d.timing.finish !== null) {
      this.endBoost(d, now);
      this.classify();
    } else {
      d.since = now + (correct ? 400 : 600);
      if (!d.retry) {
        d.slot++;
        const level = this.difficulty.currentDifficulty;
        this.bank[d.slot] ??= this.generate(level, this.bank[d.slot - 1].display);
        if (d.boostUntil) d.harder = this.generate(getHarderDifficulty(level), d.harder?.display);
      }
    }
    return { correct, penalty };
  }

  view(seat: Seat, now: number): RaceState {
    const d = this.drivers[seat];
    return {
      type: "race", mine: d.timing, rival: this.drivers[other(seat)].timing,
      question: d.timing.finish === null ? { id: d.id, display: (d.harder ?? this.bank[d.slot]).display } : null,
      elapsed: d.timing.finish ?? now - this.start + d.penalty, level: this.difficulty.currentDifficulty,
      energy: this.energy(d, now), boostMs: Math.max(0, d.boostUntil - now),
      aero: d.aero ? "active" : this.zone(d) !== undefined ? "available" : "off",
      retry: d.retry, result: this.result,
    };
  }
}
