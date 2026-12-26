/**
 * docs/specs/plots.md, _Geometry_: the numbers at the axes and the piece of a line that lies in the plot, computed by
 * hand. What a plot refuses has negative fixtures (`fixtures/invalid/schema-plot-*.yaml`).
 */
import { expect, it } from "vitest";

import { prepareFunction, PlotExpressionError } from "./functions.ts";
import { tickNumbers, visibleLine, type Pair } from "./geometry.ts";

it.each([
  [{ from: -2, to: 1, step: 1 }, ",", "−2 −1 0 1"],
  [{ from: -0.3, to: 0.3, step: 0.1 }, ",", "−0,3 −0,2 −0,1 0 0,1 0,2 0,3"],
  [{ from: 0.75, to: 1.25, step: 0.25 }, ".", "0.75 1.00 1.25"],
  [
    { from: 999999, to: 999999.002, step: 0.001 },
    ".",
    "999999.000 999999.001 999999.002",
  ],
  [{ from: -40000, to: -20000, step: 10000 }, ",", "−40000 −30000 −20000"],
  [{ from: -1.5, to: 1, step: 0.5, unit: "pi" }, ",", "−3π/2 −π −π/2 0 π/2 π"],
] as const)("the numbers of %j with %j are %s", (axis, decimal, numbers) => {
  expect(tickNumbers(axis, decimal).join(" ")).toBe(numbers);
});

// x from -4 to 6 in steps of 2 (5 cells), y from -3 to 5 in steps of 1 (8 cells).
const axes = {
  x: { from: -4, to: 6, step: 2 },
  y: { from: -3, to: 5, step: 1 },
};
it.each<[string, Pair, Pair, Pair[] | undefined]>([
  [
    "from edge to edge",
    [0, 1],
    [2, 2],
    [
      [0, 2],
      [5, 7],
    ],
  ],
  [
    "cut at the top and the bottom, falling",
    [0, 0],
    [1, -2],
    [
      [0.75, 8],
      [2.75, 0],
    ],
  ],
  [
    "the same with its points the other way round",
    [1, -2],
    [0, 0],
    [
      [0.75, 8],
      [2.75, 0],
    ],
  ],
  [
    "through points outside the plot",
    [-10, -4],
    [10, 6],
    [
      [0, 2],
      [5, 7],
    ],
  ],
  [
    "vertical, from the bottom",
    [2, 4],
    [2, 1],
    [
      [3, 0],
      [3, 8],
    ],
  ],
  [
    "along the lower edge",
    [0, -3],
    [1, -3],
    [
      [0, 0],
      [5, 0],
    ],
  ],
  ["above the plot", [0, 6], [1, 6], undefined],
  ["right of the plot", [7, 0], [7, 1], undefined],
  ["past a corner", [-4, 6], [-3, 7], undefined],
  ["only touching a corner", [-4, 5], [-3, 6], undefined],
])("a line %s", (_, a, b, visible) => {
  expect(visibleLine(a, b, axes)).toEqual(visible);
});

it("functions use radians with independent scales on the two axes", () => {
  const x = { from: -1, to: 1, step: 0.5, unit: "pi" } as const;
  const y = { from: -2, to: 2, step: 0.5 };
  const [wave] = prepareFunction("sin(x) + cos(x)", { x, y }).paths();
  expect(wave?.filter(([cell]) => Number.isInteger(cell))).toEqual([
    [0, 2],
    [1, 2],
    [2, 6],
    [3, 6],
    [4, 2],
  ]);
  expect(prepareFunction("x", { x, y: x }).paths()).toEqual([
    [
      [0, 0],
      [4, 4],
    ],
  ]);
});

it("a power binds before the minus sign and the two clipped branches stay apart", () => {
  const plot = {
    x: { from: -3, to: 3, step: 0.5 },
    y: { from: 0, to: 1.5, step: 0.5 },
  };
  const paths = prepareFunction("-x^2 / (1 + 1) + 2", plot).paths();
  expect(paths.map((p) => [p[0], p.at(-1)])).toEqual([
    [
      [2, 0],
      [4, 3],
    ],
    [
      [8, 3],
      [10, 0],
    ],
  ]);
  expect(prepareFunction("1000000*x", plot).paths()).toEqual([
    [
      [6, 0],
      [6.000003, 3],
    ],
  ]);
  expect(prepareFunction("2", plot).paths()).toEqual([]);
});

it("clips before rounding, even a fraction of a millionth of a cell outside", () => {
  const plot = { x: axes.x, y: { from: 0, to: 1000000, step: 250000 } };
  expect(prepareFunction("-0.1", plot).paths()).toEqual([]);
  expect(prepareFunction("1000000 + 0.1", plot).paths()).toEqual([]);
});

it.each([
  ["(x+1)^2 - x^2 - 2*x + 2", { from: 20000, to: 20002, step: 0.1 }, 20],
  ["(x+0.3)^8 - (x+0.1+0.2)^8 + 3", { from: 11.89, to: 11.9, step: 0.001 }, 10],
] as const)(
  "keeps %s on the edge in one piece despite cancellation",
  (source, x, width) => {
    const paths = prepareFunction(source, {
      x,
      y: { from: 0, to: 3, step: 1 },
    }).paths();
    expect(paths.map((p) => [p[0], p.at(-1)])).toEqual([
      [
        [0, 3],
        [width, 3],
      ],
    ]);
  },
);

it("keeps all three visible pieces of a quartic over a wide interval", () => {
  const paths = prepareFunction("x^4/32 - 3*x^2 + 3", {
    x: { from: -13, to: 13, step: 1 },
    y: { from: -5, to: 5, step: 1 },
  }).paths();
  expect(paths.map((p) => [p[0]?.[1], p.at(-1)?.[1]])).toEqual([
    [10, 0],
    [0, 0],
    [0, 10],
  ]);
});

it("refuses extra syntax, poles, overflow and functions beyond the drawing budget", () => {
  for (const expression of [
    "Math.sin(x)",
    "2x",
    "1e309",
    "x^-1",
    "1/(2-2)",
    "1/(1000000+0.00000001-1000000)",
    "1/(x+0.01)",
    "(1000000^8)^8",
    "-".repeat(80) + "x",
    "sin(1000000*x)",
  ]) {
    expect(() => prepareFunction(expression, axes), expression).toThrow(
      PlotExpressionError,
    );
  }
});
