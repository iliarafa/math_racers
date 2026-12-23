import assert from "node:assert/strict";
import { test } from "node:test";
import {
  additionExample, bonds, divisionExample, factors, families,
  multiplicationExample, subtraction, variables,
} from "./strategyGuide.ts";

test("each times table cell splits into whole groups and ends at its product", () => {
  for (const row of factors) {
    for (const column of factors) {
      const { diagram, steps, answer } = multiplicationExample(row, column);
      assert.equal(answer, row * column);
      assert.ok(diagram.kind === "groups" && diagram.split);
      assert.equal(diagram.rows * diagram.columns, answer);
      const remaining = column - diagram.split;
      assert.ok(remaining >= 0);
      assert.equal(steps.at(-1)?.[1], column === 1
        ? `${row} × 1 = ${row}`
        : `${row * diagram.split} + ${row * remaining} = ${answer}`);
    }
  }
});

test("all number bonds reach their selected total, including pairs that cross a ten", () => {
  for (const { total, parts } of bonds) {
    for (const left of parts) {
      const { answer, steps } = additionExample(left, total - left);
      assert.equal(answer, total);
      const final = steps.at(-1)![1].match(/^(\d+) \+ (\d+) = (\d+)$/);
      assert.ok(final);
      assert.equal(Number(final[1]) + Number(final[2]), total);
      assert.equal(Number(final[3]), total);
    }
  }
  assert.equal(additionExample(25, 75).steps[1][1], "75 + 5 = 80");
});

test("division examples show the inverse product for the selected fact family", () => {
  for (const [a, b] of families) {
    const { answer, problem, steps } = divisionExample(a, b);
    assert.equal(problem, `${a * b} ÷ ${b}`);
    assert.equal(answer, a);
    assert.equal(steps[1][1], `${a} × ${b} = ${a * b}`);
    assert.equal(steps.at(-1)?.[1], `${problem} = ${a}`);
  }
});

test("subtraction paths count up to the larger number or step down to the difference", () => {
  for (const { diagram, problem, answer } of subtraction) {
    assert.ok(diagram.kind === "jumps");
    const [a, b] = problem.split(" − ").map(Number);
    assert.equal(a - b, answer);
    const end = diagram.start + diagram.jumps[0] + diagram.jumps[1];
    assert.equal(end, diagram.start === b ? a : answer);
  }
});

test("each variable walkthrough checks its solution in the original equation", () => {
  assert.deepEqual(variables.map(item => item.steps.at(-1)?.[1]), [
    "3 + 2 = 5", "14 − 4 = 10", "3 × 4 = 12", "12 ÷ 2 = 6",
  ]);
});
