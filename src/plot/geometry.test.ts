/**
 * docs/specs/plots.md, _Geometry_: the numbers at the axes and the piece of a line that lies in the plot, computed by
 * hand. What a plot refuses has negative fixtures (`fixtures/invalid/schema-plot-*.yaml`).
 */
import { expect, it } from "vitest";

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
