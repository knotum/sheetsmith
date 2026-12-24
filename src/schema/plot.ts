/**
 * The plot of a figure (docs/specs/plots.md): `plot: { x, y, lines, points }`, a Cartesian coordinate system with
 * numbered axes, straight lines, measured polylines and points, in place of an image file. It holds numbers only: a
 * formula such as `1/2 * x` is text, so it is refused and never evaluated.
 *
 * The rules between the numbers - whole steps, what lies in the plot - are a refinement, reported at the number or the
 * line that breaks them.
 */
import { z } from "zod";

import {
  axisCells,
  decimalsOf,
  inCells,
  isInside,
  MAX_CELLS,
  MAX_DECIMALS,
  MAX_NUMBER,
  nearestStep,
  stepsFromZero,
  visibleLine,
  type AxisRange,
  type Pair,
} from "../plot/geometry.ts";
import { oneKeyObject } from "./one-key.ts";
import type { RefinementParams } from "./validate.ts";
import { inline } from "./values.ts";

const number = z.number().min(-MAX_NUMBER).max(MAX_NUMBER);

const PAIR = "a point is two numbers, [x, y]";
const pair = z
  .array(number)
  .min(2, PAIR)
  .max(2, PAIR)
  .describe(
    "A point [x, y] in the units of the axes. Numbers take a decimal point in every language: [2.5, -1], not [2,5, -1].",
  );

/** A validated `pair`, whose type cannot say that it has two entries. */
export const pairOf = (value: readonly number[]): Pair => [
  value[0] ?? 0,
  value[1] ?? 0,
];

export const PLOT_LABELS = {
  x: "What the horizontal axis shows, such as $x$ or $t$ in s (inline text without a gap).",
  y: "What the vertical axis shows, such as $y$ or $v$ in m/s (inline text without a gap).",
  line: "The line's name, such as $g$, printed beside it (inline text without a gap).",
  point:
    "The point's name, such as N or $S$, printed beside it (inline text without a gap).",
} as const;

const axis = (name: "x" | "y") =>
  z
    .strictObject({
      from: number.describe(
        "The value at the axis's first grid line: a multiple of step, such as -4.",
      ),
      to: number.describe(
        "The value at the axis's last grid line: a multiple of step above from, such as 6.",
      ),
      step: number
        .gt(0)
        .refine((value) => decimalsOf(value) <= MAX_DECIMALS, {
          error: `a step has at most ${MAX_DECIMALS} decimals`,
          params: {
            code: "wrong-type",
            hint: "Give the axis a larger or smaller unit, such as mm for m, so its numbers stay short.",
          } satisfies RefinementParams,
          when: (payload) => payload.issues.length === 0,
        })
        .describe(
          "The distance between two grid lines, in the axis's unit: a number above 0 with at most three decimals, such as 1 or 0.5. A cell of the grid is always square, one step wide and one step high.",
        ),
      label: inline.optional().describe(PLOT_LABELS[name]),
    })
    .describe(
      `The ${name === "x" ? "horizontal" : "vertical"} axis: { from, to, step, label }, such as { from: -4, to: 6, step: 1, label: $${name}$ }. from and to are multiples of step, with at most ${MAX_CELLS} steps between them.`,
    );

const plotLine = oneKeyObject({
  noun: "line",
  types: {
    slope: number.describe(
      "The slope of a straight line, a number such as 0.5; with intercept. Write a slope such as 1/3 as through: two points of the line.",
    ),
    through: z
      .array(pair)
      .min(2, "a straight line goes through two points")
      .max(2, "a straight line goes through two points")
      .describe(
        "Two different points of a straight line, [[x, y], [x, y]]. It is drawn from edge to edge of the plot; a vertical line has two points with the same x.",
      ),
    connect: z
      .array(pair)
      .min(2, "a polyline connects at least two points")
      .max(50, "a polyline connects at most 50 points")
      .describe(
        "Two to 50 points joined in this order, such as measured values: [[0, 1.2], [1, 1.9], [2, 3.1]]. It ends at its first and last point; every point lies in the plot.",
      ),
  },
  options: { label: inline.optional().describe(PLOT_LABELS.line) },
  own: {
    slope: {
      intercept: number
        .optional()
        .describe(
          "Where the line crosses the vertical axis, the value at x = 0, such as -1. Required with slope.",
        ),
    },
  },
  later: {},
  description:
    "A line: { slope, intercept }, { through: [[x, y], [x, y]] } or { connect: [[x, y], …] }, optionally with a label.",
  twoOfThem: 'Two lines are two entries of the list, each starting with "- ".',
}).meta({
  id: "plot_line",
  dependentRequired: { slope: ["intercept"], intercept: ["slope"] },
});

export type PlotLine = z.output<typeof plotLine>;

/** Two points of a straight line, or nothing for a polyline. */
const straight = (line: PlotLine): [Pair, Pair] | undefined => {
  if ("slope" in line) {
    const { slope, intercept = 0 } = line;
    return [
      [0, intercept],
      [1, slope + intercept],
    ];
  }
  if (!("through" in line)) return undefined;
  return [pairOf(line.through[0] ?? []), pairOf(line.through[1] ?? [])];
};

/** The corners of `line` as it is drawn, in cells; nothing for a straight line that misses the plot. */
export function linePath(
  line: PlotLine,
  axes: { readonly x: AxisRange; readonly y: AxisRange },
): Pair[] | undefined {
  if ("connect" in line) {
    return line.connect.map((at) => inCells(pairOf(at), axes));
  }
  const points = straight(line);
  return points && visibleLine(...points, axes);
}

/** What `plotRules` compares. */
interface PlotValue {
  readonly x: AxisRange;
  readonly y: AxisRange;
  readonly lines: readonly PlotLine[];
  readonly points: readonly { readonly at: readonly number[] }[];
}

type Issue = (
  path: (string | number)[],
  message: string,
  params: RefinementParams,
) => void;

/** Whether the axis is in order: its ends whole steps from 0, in the right order, and not too many between them. */
function axisRules(name: "x" | "y", axis: AxisRange, issue: Issue): boolean {
  const { from, to, step } = axis;
  if (to <= from) {
    issue([name, "to"], `"to" (${to}) is not above "from" (${from})`, {
      code: "plot-axis",
      sameAs: "from",
      hint: "An axis runs from its smallest value to its largest, left to right and bottom to top.",
    });
    return false;
  }
  const uneven = (
    [
      ["from", from, Math.floor],
      ["to", to, Math.ceil],
    ] as const
  ).filter(([, value]) => stepsFromZero(value, step) === undefined);
  for (const [key, value, round] of uneven) {
    issue(
      [name, key],
      `"${key}" (${value}) is not a multiple of the step ${step}`,
      {
        code: "plot-axis",
        hint: `Grid lines lie at whole steps from 0, so the numbers beside them are exact: write ${key}: ${nearestStep(value, step, round)}, or change step.`,
      },
    );
  }
  if (uneven.length > 0) return false;
  const { cells } = axisCells(axis);
  if (cells <= MAX_CELLS) return true;
  issue([name, "step"], `the axis has ${cells} steps, more than ${MAX_CELLS}`, {
    code: "plot-axis",
    hint: `Each step is one cell of the grid: write a larger step, such as ${niceStep((to - from) / 10)}, or a shorter range.`,
  });
  return false;
}

/** The smallest of 1, 2, 5, 10, … (or 0.1, 0.2, …) that is at least `value`, to propose as a step. */
function niceStep(value: number): number {
  const power = 10 ** Math.floor(Math.log10(value));
  const factor = [1, 2, 5, 10].find((each) => each * power >= value) ?? 10;
  return Number((factor * power).toPrecision(1));
}

const rangeOf = ({ x, y }: PlotValue): string =>
  `x from ${x.from} to ${x.to}, y from ${y.from} to ${y.to}`;

function plotRules(plot: PlotValue, issue: Issue): void {
  const inOrder = (["x", "y"] as const).map((name) =>
    axisRules(name, plot[name], issue),
  );
  plot.lines.forEach((line, index) => {
    const at = ["lines", index];
    if ("slope" in line && line.intercept === undefined) {
      issue(at, 'missing required key "intercept" beside "slope"', {
        code: "missing-field",
        hint: "Add it: where the line crosses the vertical axis, the value at x = 0. A line through the origin has intercept: 0.",
      });
    }
    if ("connect" in line) {
      const [first, ...others] = line.connect.map(pairOf);
      if (others.some(([x, y]) => x !== first?.[0] || y !== first[1])) return;
      issue([...at, "connect"], "all points of the line are the same", {
        code: "wrong-type",
        hint: "A line connects at least two different points. To mark one point, add it to points: { at: [x, y] }.",
      });
      return;
    }
    if (!("through" in line)) return;
    const [a, b] = [
      pairOf(line.through[0] ?? []),
      pairOf(line.through[1] ?? []),
    ];
    if (a[0] !== b[0] || a[1] !== b[1]) return;
    issue([...at, "through"], "the two points of the line are the same", {
      code: "wrong-type",
      hint: "One point does not say which way the line goes: give two different ones.",
    });
  });
  // Without its axes in order, nothing can be said to lie in the plot.
  if (inOrder.includes(false)) return;
  const outside = (path: (string | number)[], [x, y]: Pair) => {
    if (isInside([x, y], plot)) return;
    issue(path, `the point [${x}, ${y}] lies outside the plot`, {
      code: "outside-plot",
      hint: `The plot shows ${rangeOf(plot)}: correct the point, or let the axis reach it (from, to).`,
    });
  };
  plot.lines.forEach((line, index) => {
    if ("connect" in line) {
      line.connect.forEach((point, nth) => {
        outside(["lines", index, "connect", nth], pairOf(point));
      });
      return;
    }
    if ("slope" in line && line.intercept === undefined) return;
    const points = straight(line);
    if (points === undefined) return;
    const [a, b] = points;
    if (a[0] === b[0] && a[1] === b[1]) return;
    if (visibleLine(a, b, plot) !== undefined) return;
    issue(["lines", index], "the line does not cross the plot", {
      code: "outside-plot",
      hint: `The plot shows ${rangeOf(plot)}, and the line never passes through it: correct its numbers, or the range of an axis.`,
    });
  });
  plot.points.forEach(({ at }, index) => {
    outside(["points", index, "at"], pairOf(at));
  });
}

/** A coordinate system with what is drawn in it; without lines and points, an empty one with numbered axes. */
export const plot = z
  .strictObject({
    x: axis("x"),
    y: axis("y"),
    lines: z
      .array(plotLine)
      .max(6)
      .default([])
      .describe(
        "Up to six lines, each { slope, intercept }, { through: [[x, y], [x, y]] } or { connect: [[x, y], …] }, optionally with a label. The theme gives each its colour and dashes, in this order.",
      ),
    points: z
      .array(
        z
          .strictObject({
            at: pair,
            label: inline.optional().describe(PLOT_LABELS.point),
          })
          .describe("A marked point: { at: [x, y], label }."),
      )
      .max(50)
      .default([])
      .describe(
        "Up to 50 marked points, each { at: [x, y], label }; the label is optional.",
      ),
  })
  .superRefine(
    (value, context) => {
      plotRules(value, (path, message, params) => {
        context.addIssue({ code: "custom", path, message, params });
      });
    },
    { when: (payload) => payload.issues.length === 0 },
  )
  .describe(
    "A coordinate system drawn from numbers, in place of an image file: { x, y, lines, points }; x and y are { from, to, step, label }.",
  )
  .meta({ id: "plot" });

export type Plot = z.output<typeof plot>;
