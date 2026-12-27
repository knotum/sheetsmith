/**
 * The plot of a figure (docs/specs/plots.md): `plot: { x, y, lines, points }`, a Cartesian coordinate system with
 * numbered axes, straight lines, measured polylines, functions and points. Only `function` takes an arithmetic
 * expression. All coordinates, slopes and steps still take numbers only.
 *
 * The rules between the numbers - whole steps, what lies in the plot - are a refinement, reported at the number or the
 * line that breaks them.
 */
import { z } from "zod";

import {
  MAX_EXPRESSION,
  PlotExpressionError,
  prepareFunction,
} from "../plot/functions.ts";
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
            hint: "Give the axis a larger or smaller unit, such as mm for m, so its numbers stay short.",
          } satisfies RefinementParams,
          when: (payload) => payload.issues.length === 0,
        })
        .describe(
          "The distance between two grid lines in this axis's unit. Use a positive number with at most three decimals, such as 1 or 0.5. Square cells can have different steps along x and y.",
        ),
      unit: z
        .literal("pi")
        .optional()
        .describe(
          "Use multiples of π for this axis's range, step and point coordinates. Functions still use the actual values in radians.",
        ),
      label: inline.optional().describe(PLOT_LABELS[name]),
    })
    .describe(
      `The ${name === "x" ? "horizontal" : "vertical"} axis: { from, to, step, unit, label }, such as { from: -4, to: 6, step: 1, label: $${name}$ }. from and to are multiples of step, with at most ${MAX_CELLS} steps between them.`,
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
    function: z
      .string()
      .min(1)
      .describe(
        `A curve such as \`2*sin(x)\` or \`x^2/4 - 1\` in at most ${MAX_EXPRESSION} characters. Use x, decimal numbers, parentheses, +, -, *, / by a nonzero constant, ^ with an integer from 0 to 8, sin and cos. Only the graph is printed.`,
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
    "A line: { slope, intercept }, { through: [[x, y], [x, y]] }, { connect: [[x, y], …] } or { function: 'sin(x)' }, optionally with a label.",
  twoOfThem: 'Two lines are two entries of the list, each starting with "- ".',
}).meta({
  id: "plot_line",
  dependentRequired: { slope: ["intercept"], intercept: ["slope"] },
});

export type PlotLine = z.output<typeof plotLine>;

/** Two points of a straight line, or nothing for a polyline or function. */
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
      code: "schema/plot-axis",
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
        code: "schema/plot-axis",
        hint: `Grid lines lie at whole steps from 0, so the numbers beside them are exact: write ${key}: ${nearestStep(value, step, round)}, or change step.`,
      },
    );
  }
  if (uneven.length > 0) return false;
  const { cells } = axisCells(axis);
  if (cells <= MAX_CELLS) return true;
  issue([name, "step"], `the axis has ${cells} steps, more than ${MAX_CELLS}`, {
    code: "schema/plot-axis",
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

function rangeOf({ x, y }: PlotValue): string {
  const range = ({ from, to, unit }: AxisRange) =>
    `from ${from} to ${to}${unit === "pi" ? " in multiples of π" : ""}`;
  return `x ${range(x)}, y ${range(y)}`;
}

/** The visible pieces of each line, in cells. Validation and the IR use the same sampling grid. */
export function linePaths(plot: PlotValue, issue?: Issue): Pair[][][] {
  const checked = <T>(index: number, draw: () => T): T | undefined => {
    try {
      return draw();
    } catch (error) {
      if (!issue || !(error instanceof PlotExpressionError)) throw error;
      issue(["lines", index, "function"], error.message, {
        code: "schema/plot-expression",
        hint: "Use a short function such as '2*sin(x)' or 'x^2/4 - 1'. For a steep or fast-changing curve, shorten the x range or increase the y step.",
      });
      return undefined;
    }
  };
  const curves = plot.lines.map((line, i) =>
    "function" in line
      ? checked(i, () => prepareFunction(line.function, plot))
      : undefined,
  );
  const count = Math.max(1, ...curves.map((curve) => curve?.required ?? 1));
  return plot.lines.map((line, i) => {
    if ("function" in line) {
      const curve = curves[i];
      const paths = curve && checked(i, () => curve.paths(count));
      if (paths?.length === 0) {
        const radians =
          plot.x.unit || plot.y.unit ? " Functions use radians." : "";
        issue?.(
          ["lines", i, "function"],
          "the function has no visible stretch in this plot",
          {
            code: "schema/outside-plot",
            hint: `The plot shows ${rangeOf(plot)}.${radians} Check the function or extend the axes.`,
          },
        );
      }
      return paths ?? [];
    }
    if ("connect" in line)
      return [line.connect.map((at) => inCells(pairOf(at), plot))];
    const points = straight(line);
    const path = points && visibleLine(...points, plot);
    return path ? [path] : [];
  });
}

function plotRules(plot: PlotValue, issue: Issue): void {
  const inOrder = (["x", "y"] as const).map((name) =>
    axisRules(name, plot[name], issue),
  );
  plot.lines.forEach((line, index) => {
    const at = ["lines", index];
    if ("slope" in line && line.intercept === undefined) {
      issue(at, 'missing required key "intercept" beside "slope"', {
        code: "schema/missing-field",
        hint: "Add it: where the line crosses the vertical axis, the value at x = 0. A line through the origin has intercept: 0.",
      });
    }
    if ("connect" in line) {
      const [first, ...others] = line.connect.map(pairOf);
      if (others.some(([x, y]) => x !== first?.[0] || y !== first[1])) return;
      issue([...at, "connect"], "all points of the line are the same", {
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
      hint: "One point does not say which way the line goes: give two different ones.",
    });
  });
  // Without its axes in order, nothing can be said to lie in the plot.
  if (inOrder.includes(false)) return;
  const outside = (path: (string | number)[], [x, y]: Pair) => {
    if (isInside([x, y], plot)) return;
    issue(path, `the point [${x}, ${y}] lies outside the plot`, {
      code: "schema/outside-plot",
      hint: `The plot shows ${rangeOf(plot)}: correct the point, or let the axis reach it (from, to).`,
    });
  };
  const paths = linePaths(plot, issue);
  plot.lines.forEach((line, index) => {
    if ("function" in line) return;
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
    if (paths[index]?.length) return;
    issue(["lines", index], "the line does not cross the plot", {
      code: "schema/outside-plot",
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
        "Up to six lines, each { slope, intercept }, { through: [[x, y], [x, y]] }, { connect: [[x, y], …] } or { function: 'sin(x)' }, optionally with a label. The theme gives each its colour and dashes, in this order.",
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
        context.addIssue({
          code: "custom",
          path,
          message,
          params: params satisfies RefinementParams,
        });
      });
    },
    { when: (payload) => payload.issues.length === 0 },
  )
  .describe(
    "A coordinate system drawn from numbers or functions, in place of an image file. In { x, y, lines, points }, x and y are { from, to, step, unit, label }.",
  )
  .meta({ id: "plot" });

export type Plot = z.output<typeof plot>;
