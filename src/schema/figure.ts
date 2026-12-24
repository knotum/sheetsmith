/**
 * The keys of a figure (spec: _Figure keys_), shared by every place that shows one: a figure item, a row, a side block
 * and a solution (`items.ts`), and the canvas of a part's work (`canvas.ts`).
 */
import { z } from "zod";

import { plot } from "./plot.ts";
import { license } from "./shared.ts";
import { id, inline, length, plain } from "./values.ts";

/**
 * A figure's `width` when the author gives none (spec: _Figure keys_): a figure alone is centred at 0.6 of the column,
 * one in a figure row or a side block fills its own column, whose share of the text width the block sets.
 */
export const DEFAULT_WIDTH = { alone: 0.6, grouped: 1 } as const;

/** A share of the column, or a length. */
export const widthValue = z.union([z.number().gt(0).lte(1), length]);

/** The `width` key, with the default of figures `alone` or `grouped` in a row or a side block. */
export const figureWidth = (where: keyof typeof DEFAULT_WIDTH) =>
  widthValue
    .default(DEFAULT_WIDTH[where])
    .describe(
      where === "alone"
        ? `The figure's width: a fraction of the column above 0 up to 1, or a length such as 60mm. Default ${DEFAULT_WIDTH.alone}.`
        : `The figure's width: a fraction of its own column in the row or side block above 0 up to 1, or a length such as 60mm. Default ${DEFAULT_WIDTH.grouped}, the whole column.`,
    );

/**
 * The figure keys (spec: _Figure keys_). `src` names an image file and `plot` (docs/specs/plots.md) draws a coordinate
 * system from numbers: a figure has exactly one of the two. `styled`, `source` and `license` are about a file;
 * `source` and `license` are then required unless a script lies beside `src`.
 */
export const figureShape = {
  id: id.optional(),
  src: z
    .string()
    .regex(/^(?!\/)[^\\:]+\.(?:svg|png|jpg)$/)
    .describe(
      "The image file, relative to the document folder with forward slashes: an .svg, .png or .jpg such as figures/pendulum.svg.",
    ),
  plot,
  alt: plain.describe(
    "What the figure shows, for screen readers and the PDF's text layer. It is printed into student sheets, so it must not state an answer.",
  ),
  caption: inline
    .optional()
    .describe("The caption below the figure (inline text)."),
  width: figureWidth("alone"),
  styled: z
    .boolean()
    .optional()
    .describe(
      "Whether the figure takes the theme's colours and fonts (true, the default). false allows other colours; sentinel colours are still replaced.",
    ),
  source: plain
    .optional()
    .describe(
      "Where the figure comes from (attribution). Required unless a script with the same name and .py lies beside src.",
    ),
  license: license
    .optional()
    .describe(
      "The figure's licence: an SPDX id such as CC-BY-4.0, or proprietary. Required unless a script with the same name and .py lies beside src.",
    ),
};

/** What every figure is: an image file or a plot, with the keys that only a file takes. */
export const figureKinds = {
  noun: "figure",
  types: { src: figureShape.src, plot: figureShape.plot },
  own: {
    src: {
      styled: figureShape.styled,
      source: figureShape.source,
      license: figureShape.license,
    },
  },
  later: {},
};
