/**
 * The schema of `sheetsmith.config.yaml` (spec: _Config_). Unknown keys are errors at every level. `tool` and
 * `subjects` are required: a content repository pins the tool version it is written for, and a document's `subject`
 * must name one of its subjects. Every other key has a default or is optional, and the defaults keep a repository
 * private (E-12: `publish` defaults to nothing).
 *
 * `schema/config.v1.json` is generated from this schema (`pnpm schema`); the descriptions are its documentation and
 * the hints of errors about the field.
 */
import { z } from "zod";

import { localeTag } from "../locale/tag.ts";
import {
  headerField,
  idPattern,
  languageTag,
  license,
  variant,
  variants,
} from "../schema/shared.ts";
import type { RefinementParams } from "../schema/validate.ts";

/** A version such as `0.1.0` or `1.0.0-rc.1`. */
const version = z.string().regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);

/** A file name suffix may be empty or contain ASCII letters, digits, `.`, `_` and `-`. */
export const suffix = z.string().regex(/^[A-Za-z0-9._-]*$/);

const suffixDescription =
  "File name suffix of this variant (`<slug><suffix>.pdf`): letters, digits, `.`, `_` and `-`, or ''.";

export const configSchema = z
  .strictObject({
    tool: version.describe(
      "The exact Sheetsmith version this content requires. For a new folder, use the version in the tool's package.json.",
    ),
    theme: z
      .string()
      .min(1)
      .default("default")
      .describe(
        "A built-in theme name such as default, or the path of a theme directory such as ./themes/school.",
      ),
    lang: localeTag
      .default("en")
      .describe(
        "The default language of documents: a BCP 47 tag such as en or de-CH.",
      ),
    paper: z
      .enum(["a4", "letter"])
      .default("a4")
      .describe("Paper size: a4 or letter."),
    license: license
      .optional()
      .describe(
        "The default content licence: an SPDX id such as CC-BY-NC-SA-4.0, or proprietary.",
      ),
    publish: z
      .array(variant)
      .default([])
      .describe(
        "Variants copied to the publish directory unless a document says otherwise: write, compact, solution, key. [] publishes nothing.",
      ),
    header_fields: z
      .array(headerField)
      .optional()
      .describe(
        "The fill-in line on page 1 of write and compact: a list of name, date, class, printed in this order; [] hides the line. Without the key the theme token header.fields applies.",
      ),
    subjects: z
      .record(
        z.string().regex(idPattern),
        z
          .record(languageTag, z.string().min(1))
          .refine((names) => Object.keys(names).length > 0, {
            error: "it needs a name in at least one language",
          })
          .describe(
            "The subject's name per language, such as { en: Physics, de: Physik }.",
          ),
      )
      .describe(
        "The subjects of this repository. Each key is a folder under documents/ (lower case, digits and hyphens) and maps to its name per language, such as physics: { en: Physics, de: Physik }.",
      ),
    suffixes: z
      .strictObject({
        write: suffix.default("").describe(suffixDescription),
        compact: suffix.default("-compact").describe(suffixDescription),
        solution: suffix.default("-solution").describe(suffixDescription),
        key: suffix.default("-key").describe(suffixDescription),
      })
      .superRefine((suffixes, context) => {
        // `<slug><suffix>.pdf`: two variants with one suffix would write one file, and publishing `write` could
        // copy the solution.
        variants.forEach((later, index) => {
          const lower = suffixes[later].toLowerCase();
          const earlier = variants
            .slice(0, index)
            .find((other) => suffixes[other].toLowerCase() === lower);
          if (earlier === undefined) return;
          context.addIssue({
            code: "custom",
            path: [later],
            message: `"${later}" ("${suffixes[later]}") and "${earlier}" ("${suffixes[earlier]}") would write to the same file on case-insensitive file systems`,
            params: {
              code: "config/duplicate-suffix",
              sameAs: earlier,
            } satisfies RefinementParams,
          });
        });
      })
      .default({
        write: "",
        compact: "-compact",
        solution: "-solution",
        key: "-key",
      })
      .describe(
        "Choose file name suffixes that differ even when case is ignored. The defaults for write, compact, solution and key are '', -compact, -solution and -key.",
      ),
  })
  .describe(
    "The settings of a Sheetsmith content repository: a map with at least tool and subjects.",
  );

export type Config = z.output<typeof configSchema>;
