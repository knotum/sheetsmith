/**
 * The print-safety lint (spec: _Theme_, "Print safety"; docs/specs/lab.md, L-09): text and lines too pale for a copier,
 * strokes too thin for a printer and text too small to read. It runs on the merged tokens whenever a theme is loaded.
 *
 * Values are compared unrounded, with room only for floating-point error, so a value just below its minimum fails.
 */
import type { Tokens } from "./schema.ts";

type Rule = "blackness" | "length";

/** What a print must keep apart from white paper. */
const BLACKNESS = { rule: "blackness", minimum: 0.4 } as const;
/** Minimum lengths in points. */
const STROKE = { rule: "length", minimum: 0.4 } as const;
const BODY = { rule: "length", minimum: 10 } as const;
const TEXT = { rule: "length", minimum: 7 } as const;

/** Every linted token, by its path. */
const RULES = {
  "color.text": BLACKNESS,
  "color.text-muted": BLACKNESS,
  "color.line": BLACKNESS,
  "color.field-line": BLACKNESS,
  "figure.grid": BLACKNESS,
  "highlight.color": BLACKNESS,
  "stroke.hairline": STROKE,
  "stroke.rule": STROKE,
  "stroke.field": STROKE,
  "figure.stroke": STROKE,
  "size.body": BODY,
  "size.small": TEXT,
  "size.caption": TEXT,
  "size.label": TEXT,
  "size.h1": TEXT,
  "size.h2": TEXT,
  "size.eyebrow": TEXT,
  "figure.font-size": TEXT,
} as const satisfies Record<string, { rule: Rule; minimum: number }>;

/** The token paths `lint.allow` may list. */
export const printTokens: readonly string[] = Object.keys(RULES);

/** One token below its minimum. */
export interface PrintFinding {
  /** The token's path as `lint.allow` lists it, such as `color.line`. */
  readonly token: string;
  readonly message: string;
  readonly hint: string;
}

/** Far above floating-point error, far below the smallest step of an 8-bit colour with alpha (about 1.5e-9). */
const EPSILON = 1e-12;

const POINTS = { pt: 1, mm: 72 / 25.4, cm: 720 / 25.4 } as const;

/** The tokens below their minimum, whether or not the theme allows them. */
export function printFindings(tokens: Tokens): PrintFinding[] {
  return Object.entries(RULES).flatMap(([token, { rule, minimum }]) => {
    const [group = "", key = ""] = token.split(".");
    const value = (tokens as unknown as Record<string, Record<string, string>>)[
      group
    ]?.[key];
    if (value === undefined) throw new Error(`no token ${token}`);
    const measured = rule === "blackness" ? blackness(value) : points(value);
    if (measured >= minimum - EPSILON) return [];
    // Rounded down, so the message never shows a failing value as its minimum.
    const shown = String(Math.floor(measured * 1000) / 1000);
    return [
      rule === "blackness"
        ? {
            token,
            message: `"${token}" is too light to print: ${value} has a blackness of ${shown}, below ${minimum}`,
            hint: `Choose a darker colour: 1 is black, 0 white, and #999999 has exactly ${minimum}. ${allowHint(token)}`,
          }
        : {
            token,
            message: `"${token}" is too small to print: ${value}${value.endsWith("pt") ? "" : ` (${shown}pt)`} is below ${minimum}pt`,
            hint: `Use at least ${minimum}pt. ${allowHint(token)}`,
          },
    ];
  });
}

const allowHint = (token: string): string =>
  `If it prints well enough for you, add "${token}" to the theme's lint.allow.`;

/** 1 − relative luminance of `#rrggbb` or `#rrggbbaa` on white paper: 0 is white, 1 black. */
function blackness(colour: string): number {
  const channel = (index: number): number =>
    parseInt(colour.slice(1 + 2 * index, 3 + 2 * index), 16) / 255;
  const alpha = colour.length === 9 ? channel(3) : 1;
  const light = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
  // White has none, so compositing on it only scales the colour's own.
  return alpha * (1 - light);
}

/** A token length in points. */
export function points(length: string): number {
  const unit = length.slice(-2) as keyof typeof POINTS;
  return Number(length.slice(0, -2)) * POINTS[unit];
}
