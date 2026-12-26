/**
 * The closed arithmetic grammar for plot lines (docs/specs/plots.md). Only `function` uses it. Its output is a set
 * of clipped polylines, so neither the renderer nor a student IR ever receives the expression.
 */
import {
  axisCells,
  MAX_NUMBER,
  tidy,
  type AxisRange,
  type Pair,
} from "./geometry.ts";

export const MAX_EXPRESSION = 192;
const MAX_TOKENS = 64;
const MAX_SEGMENTS = 2048;
const TOLERANCE = 0.005; // cells

export class PlotExpressionError extends Error {}

/** Upper bounds on the absolute value and its first two derivatives throughout the x range. */
interface Expression {
  readonly at: (x: number) => number;
  readonly size: number;
  /** Estimated absolute roundoff, propagated through the operations before cancellation. */
  readonly error: number;
  readonly slope: number;
  readonly bend: number;
}

/** Limit intermediate values too, even where an outer operation could hide an overflow. */
function bounded(expression: Expression): Expression {
  if (
    expression.size > 1e9 ||
    !Number.isFinite(
      expression.size + expression.slope + expression.bend + expression.error,
    )
  ) {
    throw new PlotExpressionError(
      "the function's intermediate values grow too large",
    );
  }
  return expression;
}

const constant = (n: number, error = 0): Expression => ({
  at: () => n,
  size: Math.abs(n),
  error: error + Number.EPSILON * Math.abs(n),
  slope: 0,
  bend: 0,
});

/** Product rule, twice. Powers use one call of the base per sample even when nested. */
function product(a: Expression, b: Expression): Expression {
  return bounded({
    at: (x) => a.at(x) * b.at(x),
    size: a.size * b.size,
    error:
      a.error * b.size + a.size * b.error + Number.EPSILON * a.size * b.size,
    slope: a.slope * b.size + a.size * b.slope,
    bend: a.bend * b.size + 2 * a.slope * b.slope + a.size * b.bend,
  });
}

function power(base: Expression, n: number): Expression {
  let bounds = constant(1);
  for (let i = 0; i < n; i++) bounds = product(bounds, base);
  return { ...bounds, at: (x) => base.at(x) ** n };
}

/** Recursive descent. Every descent consumes a token, so the token cap bounds the stack as well. */
function parse(source: string, extent: number): Expression {
  if (source.length > MAX_EXPRESSION)
    throw new PlotExpressionError("the function is too long");
  const tokens = source.match(/\d+(?:\.\d+)?|\.\d+|[a-z]+|\S/g) ?? [];
  if (tokens.length > MAX_TOKENS)
    throw new PlotExpressionError(
      `a function takes at most ${MAX_TOKENS} tokens`,
    );
  let index = 0;
  let variables = 0;
  const take = (key: string) => {
    if (tokens[index] !== key) return false;
    index++;
    return true;
  };

  function atom(): Expression {
    const token = tokens[index++];
    if (token === "x") {
      variables++;
      return {
        at: (x) => x,
        size: extent,
        error: Number.EPSILON * extent,
        slope: 1,
        bend: 0,
      };
    }
    if (token === "(" || token === "sin" || token === "cos") {
      if (token !== "(" && !take("("))
        throw new PlotExpressionError(`use parentheses after ${token}`);
      const inner = sum();
      if (!take(")"))
        throw new PlotExpressionError("expected a closing parenthesis");
      if (token === "(") return inner;
      const trig = token === "sin" ? Math.sin : Math.cos;
      // The first and second derivatives of sin and cos are bounded by 1.
      return bounded({
        at: (x) => trig(inner.at(x)),
        size: 1,
        error: inner.error + Number.EPSILON,
        slope: inner.slope,
        bend: inner.slope ** 2 + inner.bend,
      });
    }
    if (token === undefined || !/^[\d.]/.test(token) || token === ".") {
      throw new PlotExpressionError(
        "expected a number, x, parentheses, sin or cos",
      );
    }
    const value = Number(token);
    if (value > MAX_NUMBER)
      throw new PlotExpressionError(
        `a number in a function is at most ${MAX_NUMBER}`,
      );
    return constant(value);
  }

  function signed(): Expression {
    if (take("+")) return signed();
    if (take("-")) return product(constant(-1), signed());
    const base = atom();
    if (!take("^")) return base;
    const exponent = tokens[index++];
    if (exponent === undefined || !/^[0-8]$/.test(exponent)) {
      throw new PlotExpressionError(
        "a power needs an integer exponent from 0 to 8",
      );
    }
    return power(base, Number(exponent));
  }

  function term(): Expression {
    let result = signed();
    while (tokens[index] === "*" || tokens[index] === "/") {
      const operator = tokens[index++];
      const before = variables;
      const right = signed();
      if (operator === "*") result = product(result, right);
      else {
        // A divisor depending on x could vanish anywhere between samples. Refuse it before drawing.
        const divisor = variables === before ? right.at(0) : 0;
        if (divisor === 0) {
          throw new PlotExpressionError("divide only by a nonzero constant");
        }
        // The derivative of the reciprocal amplifies roundoff in a small divisor.
        result = product(
          result,
          bounded(constant(1 / divisor, right.error / divisor ** 2)),
        );
      }
    }
    return result;
  }

  function sum(): Expression {
    let result = term();
    while (tokens[index] === "+" || tokens[index] === "-") {
      const sign = tokens[index++] === "+" ? 1 : -1;
      const a = result;
      const b = term();
      result = bounded({
        at: (x) => a.at(x) + sign * b.at(x),
        size: a.size + b.size,
        error: a.error + b.error + Number.EPSILON * (a.size + b.size),
        slope: a.slope + b.slope,
        bend: a.bend + b.bend,
      });
    }
    return result;
  }

  const expression = sum();
  if (index !== tokens.length)
    throw new PlotExpressionError("expected an operator between terms");
  return expression;
}

/** A plot uses the largest required sampling count so equivalent functions have comparable paths. */
export function prepareFunction(
  source: string,
  { x, y }: { readonly x: AxisRange; readonly y: AxisRange },
) {
  const scaleX = x.unit === "pi" ? Math.PI : 1;
  const scaleY = y.unit === "pi" ? Math.PI : 1;
  const f = parse(source, Math.max(Math.abs(x.from), Math.abs(x.to)) * scaleX);
  const width = axisCells(x).cells;
  const height = axisCells(y).cells;
  // Linear interpolation on an interval h misses by at most max |f''| * h² / 8. Use a whole number of
  // intervals per cell to include every grid line. A function known to be straight needs just its ends.
  const perCell =
    x.step * scaleX * Math.sqrt(f.bend / (8 * TOLERANCE * y.step * scaleY));
  const required = f.bend === 0 ? 1 : width * Math.max(1, Math.ceil(perCell));
  if (required > MAX_SEGMENTS) {
    throw new PlotExpressionError(
      `the function needs more than ${MAX_SEGMENTS} segments at this scale`,
    );
  }
  const roundoff = f.error / scaleY;
  if (roundoff > TOLERANCE * y.step) {
    throw new PlotExpressionError(
      "the function loses too much precision at this scale",
    );
  }
  const sample = (across: number): Pair => {
    const value = f.at((x.from + across * x.step) * scaleX) / scaleY;
    if (!Number.isFinite(value))
      throw new PlotExpressionError("the function has no finite value");
    // Allow for cancellation at an edge, but clip before rounding to IR precision. Rounding
    // first could pull an entire line just outside a large cell onto the border.
    const at = (edge: number) =>
      Math.abs(value - edge) <=
      roundoff + 4 * Number.EPSILON * Math.max(1, Math.abs(edge));
    const up = at(y.from) ? 0 : at(y.to) ? height : (value - y.from) / y.step;
    return [across, up];
  };
  return {
    required,
    paths: (count = required) => {
      const n =
        f.bend === 0 ? 1 : Math.min(MAX_SEGMENTS, Math.max(required, count));
      return clipPath(n, height, (i) => sample((i * width) / n));
    },
  };
}

/** Clip in full precision. A return to the grid begins a new path. */
function clipPath(
  count: number,
  height: number,
  sample: (i: number) => Pair,
): Pair[][] {
  const paths: Pair[][] = [];
  let previous = sample(0);
  for (let i = 1; i <= count; i++) {
    const [ax, ay] = previous;
    previous = sample(i);
    const [bx, by] = previous;
    if (Math.max(ay, by) < 0 || Math.min(ay, by) > height) continue;
    const clip = (u: number, v: number): Pair => {
      if (v >= 0 && v <= height) return [tidy(u), tidy(v)];
      const edge = v < 0 ? 0 : height;
      return [tidy(ax + ((bx - ax) * (edge - ay)) / (by - ay)), edge];
    };
    const a = clip(ax, ay);
    const b = clip(bx, by);
    if (a[0] === b[0] && a[1] === b[1]) continue;
    const path = paths.at(-1);
    const end = path?.at(-1);
    if (path && end?.[0] === a[0] && end[1] === a[1]) path.push(b);
    else paths.push([a, b]);
  }
  return paths;
}
