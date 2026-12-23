export type Step = [instruction: string, calculation: string];

export type Example = {
  problem: string;
  method: string;
  answer: number;
  steps: Step[];
  diagram:
    | { kind: "bonds"; left: number; right: number }
    | { kind: "jumps"; start: number; jumps: [number, number] }
    | { kind: "groups"; rows: number; columns: number; split?: number }
    | { kind: "variable" };
};

export const factors = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const families = [[3, 4], [5, 6], [7, 8], [9, 4], [6, 7]] as const;
export const bonds = [
  { total: 10, parts: [1, 2, 3, 4, 5] },
  { total: 20, parts: [10, 12, 15, 17, 19] },
  { total: 100, parts: [50, 25, 30, 40, 45] },
];

export const additionTips: Step[] = [
  ["Make a ten first", "8 + 6 = 10 + 4 = 14"],
  ["To add 9, add 10 and take away 1", "7 + 9 = 17 − 1 = 16"],
  ["Double 6 and add 1 more", "6 + 7 = 12 + 1 = 13"],
];

export function additionExample(left: number, right: number): Example {
  const answer = left + right;
  const start = Math.max(left, right);
  const part = Math.min(left, right);
  const jump = 10 - start % 10;
  const steps: Step[] = [];
  if (start === part) {
    steps.push(["Both parts are the same", `Double ${part}`], ["Add the two equal parts", `${part} + ${part} = ${answer}`]);
  } else if (jump < part && jump < 10) {
    steps.push(
      [`Split ${part} to reach the next ten`, `${part} = ${jump} + ${part - jump}`],
      ["Make a round number", `${start} + ${jump} = ${start + jump}`],
      ["Add the rest", `${start + jump} + ${part - jump} = ${answer}`],
    );
  } else {
    steps.push(["Start with the larger part", String(start)], [`Count on by ${part}`, `${start} + ${part} = ${answer}`]);
  }
  return {
    problem: `${left} + ${right}`, method: "Number bonds", answer, steps,
    diagram: { kind: "bonds", left, right },
  };
}

export function multiplicationExample(rows: number, columns: number): Example {
  const answer = rows * columns;
  const split = columns > 5 ? 5 : 1;
  const rest = columns - split;
  const steps: Step[] = [];
  if (columns === 1) {
    steps.push(["Count the dots in one column", `${rows} ${rows === 1 ? "dot" : "dots"}`],
      ["One group keeps the number the same", `${rows} × 1 = ${rows}`]);
  } else {
    steps.push([`Start with ${split === 1 ? "one group" : "five groups"} of ${rows}`, `${rows} × ${split} = ${rows * split}`]);
    if (rest > 1) steps.push([`Find the other ${rest} groups`, `${rows} × ${rest} = ${rows * rest}`]);
    steps.push([rest === 1 ? "Add one more group" : "Add both parts", `${rows * split} + ${rows * rest} = ${answer}`]);
  }
  return {
    problem: `${rows} × ${columns}`, answer, steps,
    method: columns === 1 ? "One group" : `Split ${columns} into ${split} and ${rest}`,
    diagram: { kind: "groups", rows, columns, split },
  };
}

export function divisionExample(rows: number, columns: number): Example {
  const total = rows * columns;
  return {
    problem: `${total} ÷ ${columns}`, method: "Think multiplication", answer: rows,
    diagram: { kind: "groups", rows, columns },
    steps: [
      [`How many groups of ${columns} make ${total}?`, `? × ${columns} = ${total}`],
      ["Use the times table", `${rows} × ${columns} = ${total}`],
      ["Read it as division", `${total} ÷ ${columns} = ${rows}`],
    ],
  };
}

export const subtraction: Example[] = [
  {
    problem: "15 − 7", method: "Count up", answer: 8,
    diagram: { kind: "jumps", start: 7, jumps: [3, 5] },
    steps: [["Reach the next ten", "7 + 3 = 10"], ["Count on to 15", "10 + 5 = 15"], ["Add the two jumps", "3 + 5 = 8"]],
  },
  {
    problem: "23 − 9", method: "Take away 10", answer: 14,
    diagram: { kind: "jumps", start: 23, jumps: [-10, 1] },
    steps: [["Subtract 10 first", "23 − 10 = 13"], ["Put 1 back", "13 + 1 = 14"]],
  },
  {
    problem: "50 − 28", method: "Round to 30", answer: 22,
    diagram: { kind: "jumps", start: 50, jumps: [-30, 2] },
    steps: [["Round 28 up to 30", "50 − 30 = 20"], ["Put 2 back", "20 + 2 = 22"]],
  },
  {
    problem: "100 − 63", method: "Split tens and ones", answer: 37,
    diagram: { kind: "jumps", start: 100, jumps: [-60, -3] },
    steps: [["Subtract the tens", "100 − 60 = 40"], ["Subtract the ones", "40 − 3 = 37"]],
  },
];

function variable(problem: string, method: string, inverse: string, answer: number): Example {
  return {
    problem, method, answer, diagram: { kind: "variable" },
    steps: [
      [`${method} on both sides`, `x = ${inverse}`],
      ["Work it out", `x = ${answer}`],
      ["Check the answer", problem.replace("x", String(answer))],
    ],
  };
}

export const variables = [
  variable("x + 2 = 5", "Subtract 2", "5 − 2", 3),
  variable("x − 4 = 10", "Add 4", "10 + 4", 14),
  variable("3 × x = 12", "Divide by 3", "12 ÷ 3", 4),
  variable("x ÷ 2 = 6", "Multiply by 2", "6 × 2", 12),
];
