import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateGPScore, calculatePSTScore, DRIVERS } from "./gameLogic.ts";
import { categories, multipliers, rules } from "./regulations.ts";
import { QUICK_RACE_LAPS } from "./quickRace.ts";

test("each regulation has one category and a working next destination", () => {
  const topics = Object.values(categories).flat();
  assert.equal(topics.length, 19);
  assert.deepEqual([...topics].sort(), Object.keys(rules).sort());
  for (const topic of topics) {
    const { related } = rules[topic];
    assert.notEqual(related, topic);
    assert.ok(related === "scores" || topics.includes(related));
  }
  assert.deepEqual(topics.filter(topic => rules[topic].related === "scores"), ["free-practice", "leaderboard"]);
});

test("Quick Race shows the selectable distances and separate boards", () => {
  const race = rules["quick-race"];
  assert.deepEqual(race.metric.match(/\d+/g)?.map(Number), [...QUICK_RACE_LAPS]);
  assert.match(race.steps.flat().join(" "), /distance has its own leaderboard/);
});

test("difficulty multipliers agree with practice and Race Day at one lap per second", () => {
  assert.deepEqual(multipliers.map(([name]) => name), DRIVERS.map(driver => driver.name));
  for (const [index, { difficulty }] of DRIVERS.entries()) {
    const expected = parseFloat(multipliers[index][1]) * 1000;
    assert.equal(calculatePSTScore(100000, 0, difficulty, 100), expected);
    assert.equal(calculateGPScore(50000, 0, difficulty, 50, false), expected);
    assert.equal(calculateGPScore(50000, 0, difficulty, 50, true), expected * 1.25);
  }
});
