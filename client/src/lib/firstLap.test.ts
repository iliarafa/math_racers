import assert from "node:assert/strict";
import { test } from "node:test";
import { answerFirstLap, firstLapFinished, firstLapQuestion, startFirstLap } from "./firstLap.ts";
import { displayedLap } from "./raceHud.ts";

test("three typed answers win, with the last equation still displayed during feedback", () => {
  let lap = startFirstLap();
  assert.equal(firstLapQuestion(lap).display, "7 + 5");
  for (const answer of ["12", "14", "16"]) lap = answerFirstLap(lap, answer);
  assert.deepEqual([lap.player.length, lap.bot.length], [3, 0]);
  assert.equal(firstLapFinished(lap), true);
  assert.equal(displayedLap(lap.player, "correct").lap, 3);
  assert.equal(answerFirstLap(lap, "10"), lap);
});

test("empty input does nothing and any wrong number gives the bot a lap, with the same sum to retry", () => {
  const start = startFirstLap();
  assert.equal(answerFirstLap(start, ""), start);
  const miss = answerFirstLap(start, "100");
  assert.equal(firstLapQuestion(miss), firstLapQuestion(start));
  assert.deepEqual([miss.player.length, miss.bot.length, miss.attempts], [0, 1, 1]);
  const retry = answerFirstLap(miss, "12");
  assert.equal(retry.player[0].sectorColor, "red");
  assert.equal(retry.attempts, 0);
  assert.equal(firstLapQuestion(retry).display, "8 + 6");
  assert.equal(answerFirstLap(retry, "14").player[1].sectorColor, "green");
});

test("a third warning ends the demo and a replay moves past the missed sum", () => {
  let lap = startFirstLap();
  for (const answer of ["10", "13", "12", "14", "15"]) lap = answerFirstLap(lap, answer);
  assert.deepEqual([lap.player.length, lap.bot.length], [2, 3]);
  assert.equal(firstLapFinished(lap), true);
  assert.equal(firstLapQuestion(lap).answer, 16);
  assert.equal(answerFirstLap(lap, "16"), lap);
  const replay = startFirstLap(lap);
  assert.equal(firstLapFinished(replay), false);
  assert.deepEqual([replay.player.length, replay.bot.length, replay.attempts], [0, 0, 0]);
  assert.equal(firstLapQuestion(replay).display, "6 + 5");
});

test("replays cycle through the demo questions without changing the opening sum on a fresh visit", () => {
  let lap = startFirstLap();
  for (let race = 0; race < 5; race++) {
    const seen = new Set<string>();
    for (let turn = 0; turn < 3; turn++) {
      const q = firstLapQuestion(lap);
      assert.equal(seen.has(q.display), false);
      seen.add(q.display);
      lap = answerFirstLap(lap, String(q.answer));
    }
    assert.equal(firstLapFinished(lap), true);
    lap = startFirstLap(lap);
    assert.equal(seen.has(firstLapQuestion(lap).display), false);
  }
  assert.equal(firstLapQuestion(startFirstLap()).display, "7 + 5");
});
