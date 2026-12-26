/**
 * The geometry of a Cartesian plot (docs/specs/plots.md): from numbers in the units of the axes to grid cells, the
 * one coordinate system the renderer draws in. Pure arithmetic on validated numbers: nothing here knows YAML, the IR or
 * Typst, so a plotting grid to write on can later share the same axes.
 *
 * An axis covers whole steps, and `from` and `to` are multiples of `step`, so 0 is always on a grid line and every
 * number at a tick is exact. In cells, the lower left corner of the grid is [0, 0] and one step is 1 on either axis.
 */

/** One axis as the author writes it: its first and last value and the distance between two grid lines. */
export interface AxisRange {
  readonly from: number;
  readonly to: number;
  readonly step: number;
  readonly unit?: "pi" | undefined;
}

/** A point, [x, y]. */
export type Pair = readonly [number, number];

/** The most grid cells along one axis, the most decimals of a step, and the largest number either way. */
export const MAX_CELLS = 50;
export const MAX_DECIMALS = 3;
export const MAX_NUMBER = 1_000_000;

/** Far above the rounding of a quotient of two numbers in these bounds, far below anything visible. */
const EPSILON = 1e-6;

/** The decimals `value` is written with: 1 for 0.5. */
export const decimalsOf = (value: number): number =>
  String(value).includes("e-")
    ? Infinity
    : (String(value).split(".")[1]?.length ?? 0);

/** How many steps `value` is from 0, when it is a whole number of them. */
export function stepsFromZero(value: number, step: number): number | undefined {
  const steps = Math.round(value / step);
  // `+ 0` turns -0 into 0.
  return Math.abs(value / step - steps) < EPSILON ? steps + 0 : undefined;
}

/** The multiple of `step` at or next to `value`, away from the plot: what a hint proposes for `from` or `to`. */
export const nearestStep = (
  value: number,
  step: number,
  round: (steps: number) => number,
): number => Number((round(value / step) * step).toFixed(decimalsOf(step)));

/** A valid axis in steps: how many from 0 its first grid line is (negative left of it), and how many cells it has. */
export function axisCells({ from, to, step }: AxisRange): {
  readonly first: number;
  readonly cells: number;
} {
  const first = Math.round(from / step) + 0;
  return { first, cells: Math.round(to / step) - first };
}

/** A coefficient of π is exact in thousandths because the step has at most three decimals. */
function fraction(value: number): Pair {
  const thousandths = Math.round(value * 1000);
  let [a, b] = [thousandths, 1000];
  while (b !== 0) [a, b] = [b, a % b];
  return [thousandths / a, 1000 / a];
}

/** How many cells to the next half-integer multiple of π, counting from zero. */
export function majorInterval(axis: AxisRange): number | undefined {
  return axis.unit === "pi" ? fraction(2 * axis.step)[1] : undefined;
}

/** The printed numbers at all grid lines, as reduced multiples of π or in the document's decimal notation. */
export function tickNumbers(axis: AxisRange, decimal: "." | ","): string[] {
  const { first, cells } = axisCells(axis);
  const decimals = decimalsOf(axis.step);
  return Array.from({ length: cells + 1 }, (_, index) => {
    const steps = first + index;
    if (steps === 0) return "0";
    const sign = steps < 0 ? "\u2212" : "";
    const value = Math.abs(steps * axis.step);
    if (axis.unit === "pi") {
      const [n, d] = fraction(value);
      return `${sign}${n === 1 ? "" : n}π${d === 1 ? "" : `/${d}`}`;
    }
    return sign + value.toFixed(decimals).replace(".", decimal);
  });
}

/** Rounded far below a printer's dot, so the IR holds no floating-point noise; never -0. */
export const tidy = (value: number): number =>
  Math.round(value * 1e6) / 1e6 + 0;

/** The point `[x, y]` in cells. */
export const inCells = (
  [x, y]: Pair,
  axes: { readonly x: AxisRange; readonly y: AxisRange },
): Pair => [
  tidy((x - axes.x.from) / axes.x.step),
  tidy((y - axes.y.from) / axes.y.step),
];

/** Whether the point lies in the plot or on its edge. */
export const isInside = (
  [x, y]: Pair,
  axes: { readonly x: AxisRange; readonly y: AxisRange },
): boolean =>
  x >= axes.x.from && x <= axes.x.to && y >= axes.y.from && y <= axes.y.to;

/**
 * The piece of the straight line through `a` and `b`, which goes on beyond both, that lies in the plot: its two ends in
 * cells, the left (for a vertical line the lower) one first. Nothing for a line that misses the plot or only touches a
 * corner of it. The points themselves may lie outside.
 */
export function visibleLine(
  a: Pair,
  b: Pair,
  axes: { readonly x: AxisRange; readonly y: AxisRange },
): [Pair, Pair] | undefined {
  const flip = b[0] < a[0] || (b[0] === a[0] && b[1] < a[1]);
  const [start, end] = flip ? [b, a] : [a, b];
  // Liang-Barsky, without an end on either side: the range of `t` in which start + t * way lies between all edges.
  let [low, high] = [-Infinity, Infinity];
  const cells: [number, number][] = [];
  for (const [axis, index] of [
    [axes.x, 0],
    [axes.y, 1],
  ] as const) {
    const at = (start[index] - axis.from) / axis.step;
    const way = (end[index] - start[index]) / axis.step;
    const edge = (axis.to - axis.from) / axis.step;
    cells.push([at, way]);
    if (way === 0) {
      if (at < 0 || at > edge) return undefined;
      continue;
    }
    const [near, far] = [-at / way, (edge - at) / way];
    low = Math.max(low, Math.min(near, far));
    high = Math.min(high, Math.max(near, far));
  }
  const point = (t: number): Pair => {
    const [x = 0, y = 0] = cells.map(([at, way]) => tidy(at + t * way));
    return [x, y];
  };
  if (!(high > low)) return undefined;
  const [first, last] = [point(low), point(high)];
  return Math.hypot(last[0] - first[0], last[1] - first[1]) < EPSILON
    ? undefined
    : [first, last];
}
