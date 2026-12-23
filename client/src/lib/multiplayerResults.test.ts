import assert from "node:assert/strict";
import { test } from "node:test";
import { DNF_TIME, type MultiplayerResult } from "@shared/multiplayer";
import { multiplayerResults } from "./multiplayerResults";

const race: MultiplayerResult = {
  winnerId: "guest",
  hostFinishTime: 42000, guestFinishTime: 44000,
  hostMistakes: 2, guestMistakes: 1,
};

test("both Multiplayer towers put the winner first even when the winner took longer", () => {
  const host = multiplayerResults(race, true, "host", "Leo");
  const guest = multiplayerResults(race, false, "guest", "Alex");
  assert.equal(host.position, "P2");
  assert.equal(host.summary, "Leo wins with fewer mistakes.");
  assert.equal(guest.position, "P1");
  assert.equal(guest.summary, "You win with fewer mistakes.");
  assert.deepEqual(host.rows, [
    { driver: "Leo", mine: false, time: 44000, mistakes: 1 },
    { driver: "You", mine: true, time: 42000, mistakes: 2 },
  ]);
  assert.deepEqual(guest.rows.map(row => row.time), [44000, 42000]);
});

test("equal mistakes use the clock and exact ties follow the server decision", () => {
  const tied = { ...race, winnerId: "host", hostMistakes: 1 };
  assert.equal(multiplayerResults(tied, false, "guest", "Alex").summary, "Alex wins on time.");
  const exact = multiplayerResults({ ...tied, guestFinishTime: 42000 }, true, "host", "Leo");
  assert.equal(exact.position, "P1");
  assert.equal(exact.summary, "Level on mistakes and time.");
});

test("a retirement is reported as DNF, including when both drivers retire", () => {
  const dnf = { ...race, hostFinishTime: DNF_TIME };
  assert.equal(multiplayerResults(dnf, true, "host", "Leo").position, "DNF");
  assert.equal(multiplayerResults(dnf, false, "guest", "Alex").summary, "Alex did not finish.");
  assert.equal(multiplayerResults({ ...dnf, guestFinishTime: DNF_TIME }, true, "host", "Leo").summary,
    "Neither driver finished.");
});
