/**
 * The canvas of a part's work (docs/specs/canvas.md): a coordinate system or an image to draw on, with the keys of a
 * figure (`figure.ts`). A plot's square cells follow from its `width`; an image takes the `height` to draw in.
 */
import { z } from "zod";

import {
  DEFAULT_WIDTH,
  figureKinds,
  figureShape,
  widthValue,
} from "./figure.ts";
import { oneKeyObject } from "./one-key.ts";
import type { RefinementParams } from "./validate.ts";
import { length } from "./values.ts";

/** The IR schema (`src/ir/schema.ts`) reuses it. */
export const canvasHeight = length.describe(
  "The height of the image, as a length such as 70mm: the space to draw in. Required with src; the image keeps its proportions.",
);

export const canvas = oneKeyObject({
  noun: "canvas",
  types: figureKinds.types,
  options: {
    alt: figureShape.alt.describe(
      "What is printed to draw on, for screen readers and the PDF's text layer. It is in the student sheet, so it must not state what to draw.",
    ),
  },
  own: {
    src: { ...figureKinds.own.src, height: canvasHeight.optional() },
    plot: {
      width: widthValue
        .optional()
        .describe(
          `The width of the coordinate system with its numbers: a fraction of the column above 0 up to 1, or a length such as 90mm. The theme sets the default (field.canvas-width, normally ${DEFAULT_WIDTH.alone}). Its cells are square, so this sets its height too.`,
        ),
    },
  },
  later: {},
  description:
    "What students draw on, all of it printed for them: { plot, alt, width } for a coordinate system with numbered axes, or { src, height, alt, source, license, styled } for an image. The worked drawing is a figure in the part's solution.",
})
  .superRefine(
    (value, context) => {
      if (!("src" in value) || value.height !== undefined) return;
      context.addIssue({
        code: "custom",
        message: 'missing required key "height" beside "src"',
        params: {
          code: "schema/missing-field",
          hint: `Add it. ${canvasHeight.description ?? ""}`,
        } satisfies RefinementParams,
      });
    },
    { when: (payload) => payload.issues.length === 0 },
  )
  .meta({
    id: "canvas",
    dependentRequired: {
      src: ["height"],
      ...Object.fromEntries(
        ["styled", "source", "license", "height"].map((key) => [key, ["src"]]),
      ),
      width: ["plot"],
    },
  });

export type Canvas = z.output<typeof canvas>;
