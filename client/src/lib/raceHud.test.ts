import { test } from "node:test";
import assert from "node:assert/strict";
import { displayedLap, livePositions, type Sector } from "./raceHud";

test("a flash belongs to the question answered, not the next lap", () => {
  const sectors: Sector[] = [{ sectorColor: "purple" }];
  assert.deepEqual(displayedLap(sectors, "correct"), { lap: 1, purple: true });
  assert.deepEqual(displayedLap(sectors, "idle"), { lap: 2, purple: false });
  assert.equal(displayedLap(sectors, "incorrect").lap, 2);
  assert.equal(displayedLap([...sectors, { sectorColor: "red" }], "incorrect", true).lap, 2);
});

test("use the main sector for feedback and count bonus sectors for the next lap", () => {
  const sectors: Sector[] = [
    { sectorColor: "green" },
    { sectorColor: "purple", isBonus: true },
  ];
  assert.deepEqual(displayedLap(sectors, "correct"), { lap: 1, purple: false });
  assert.equal(displayedLap(sectors, "idle").lap, 3);
});

test("live positions prioritise fewer mistakes, then distance, with neutral ties", () => {
  assert.deepEqual(livePositions(0, 0, 0, 0), ["=", "="]);
  assert.deepEqual(livePositions(3, 1, 2, 0), ["P2", "P1"]);
  assert.deepEqual(livePositions(1, 0, 2, 1), ["P1", "P2"]);
  assert.deepEqual(livePositions(3, 1, 2, 1), ["P1", "P2"]);
  assert.deepEqual(livePositions(1, 0, 2, 0), ["P2", "P1"]);
});
