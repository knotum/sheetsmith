/**
 * Field types that the config and the document schema share (spec: _Config_, _Document fields_): the config sets a
 * default, a document may override it. One definition each, so both schemas and their JSON Schemas agree.
 */
import { z } from "zod";

/** The four output variants (E-03), in their canonical order. */
export const variants = ["write", "compact", "solution", "key"] as const;
export const variant = z.enum(variants);
export type Variant = z.infer<typeof variant>;

/** A BCP 47 language tag such as `en` or `de-CH`. Whether a locale exists for it is checked where it is used. */
export const languageTag = z
  .string()
  .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/);

/** An SPDX licence id such as `CC-BY-NC-SA-4.0`, or `proprietary`. Checked for shape only. */
export const license = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.+-]*$/);

/** The fields of the fill-in line on page 1. */
export const headerField = z.enum(["name", "date", "class"]);

/** Ids and other keys an author picks: lower case, digits and single hyphens, starting with a letter. */
export const idPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
