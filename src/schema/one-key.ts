/**
 * Maps that are told apart by which key they hold, not by a `type` field: an item (`- text: …`, `- part: …`), a work
 * field (`{ lines: 4 }`) and an answer spec (`{ choice: b }`). The spec writes them this way because it reads best in
 * YAML; this module turns that shape into one zod schema per kind:
 *
 * - exactly one type key, plus the kind's options (`label` on a field): none is `schema/missing-field`, two are
 *   `schema/several-types` at the one written second (usually an item that lost its `- `);
 * - an option of one type only (`ticks` of a `graph`) is listed in `own` under that type: beside another type it is
 *   `schema/unknown-key`.
 *
 * The generated JSON Schema states the rule as `oneOf` (one `required` key each), so an editor flags a second type
 * key too.
 */
import { z } from "zod";

import type { RefinementParams } from "./validate.ts";

/** The object schemas that refuse some keys for a reason, with the hint for each (`refuseKeys`). */
export const refusedKeys = new WeakMap<
  z.ZodType,
  Readonly<Record<string, string>>
>();

/** `schema`, whose unknown keys `reasons` get a hint of their own: why there is no such key, and what to write. */
export function refuseKeys<Schema extends z.ZodType>(
  schema: Schema,
  reasons: Readonly<Record<string, string>>,
): Schema {
  refusedKeys.set(schema, reasons);
  return schema;
}

/** The options that only one type takes, by its key. */
type OwnOptions = Readonly<Record<string, z.ZodRawShape>>;
/** No type has options of its own: no type key is empty. */
type NoOwnOptions = Readonly<Record<"", z.ZodRawShape>>;

/** The output of a one-key map: exactly one of the type keys, with its value and its own options, plus the options. */
export type OneKey<
  Types extends z.ZodRawShape,
  Options extends z.ZodRawShape,
  Own extends OwnOptions = NoOwnOptions,
> = {
  [K in keyof Types]: { [P in K]: z.output<Types[P]> } & (K extends keyof Own
    ? z.output<z.ZodObject<Own[K], z.core.$strict>>
    : unknown);
}[keyof Types] &
  z.output<z.ZodObject<Options, z.core.$strict>>;

/** What an author writes for a one-key map. */
export type OneKeyInput<
  Types extends z.ZodRawShape,
  Options extends z.ZodRawShape,
  Own extends OwnOptions = NoOwnOptions,
> = {
  [K in keyof Types]: { [P in K]: z.input<Types[P]> } & (K extends keyof Own
    ? z.input<z.ZodObject<Own[K], z.core.$strict>>
    : unknown);
}[keyof Types] &
  z.input<z.ZodObject<Options, z.core.$strict>>;

export interface OneKeySpec<
  Types extends z.ZodRawShape,
  Options extends z.ZodRawShape,
  Own extends OwnOptions = NoOwnOptions,
> {
  /** The kind in messages: "item", "work field". */
  readonly noun: string;
  /** The type keys and their values. */
  readonly types: Types;
  /** Keys every type may carry, such as a field's `label`; a key whose schema is not optional is required with each. */
  readonly options: Options;
  /** Keys only one type may carry, by that type's key; each schema is already optional and has no default. */
  readonly own?: Own;
  /** The editor documentation of the map, and the hint of errors about it. */
  readonly description: string;
  /** How to write two of them, where a list allows it: added to the hint of `schema/several-types`. */
  readonly twoOfThem?: string;
  /** The name of its definition in the generated JSON Schemas, for a map that several places hold. */
  readonly id?: string;
}

/** A map with exactly one type key of `spec.types`, plus `spec.options`. */
export function oneKeyObject<
  Types extends z.ZodRawShape,
  Options extends z.ZodRawShape,
  Own extends OwnOptions = NoOwnOptions,
>(
  spec: OneKeySpec<Types, Options, Own>,
): z.ZodType<OneKey<Types, Options, Own>, OneKeyInput<Types, Options, Own>> {
  const typeKeys = Object.keys(spec.types);
  const optionalTypes = Object.fromEntries(
    Object.entries(spec.types).map(([key, schema]) => [
      key,
      (schema as z.ZodType).optional(),
    ]),
  );
  const ownOptions = Object.entries(spec.own ?? {}).flatMap(([type, shape]) =>
    Object.entries(shape).map(([key, schema]) => ({ type, key, schema })),
  );
  const listed = listOf(typeKeys);
  const optionKeys = (optional: boolean) =>
    Object.entries(spec.options).flatMap(([key, schema]) =>
      (schema as z.ZodType).safeParse(undefined).success === optional
        ? [key]
        : [],
    );
  const [required, optional] = [optionKeys(false), optionKeys(true)];
  const rule = `Each ${spec.noun} is a map with exactly one of the keys ${listed}${
    required.length === 0 ? "" : `, with ${required.join(" and ")}`
  }${optional.length === 0 ? "" : `, and optionally ${listOf(optional)}`}.`;

  const described = z
    .strictObject({
      ...optionalTypes,
      ...Object.fromEntries(ownOptions.map(({ key, schema }) => [key, schema])),
      ...spec.options,
    })
    .superRefine(
      (value, context) => {
        const present = typeKeys.filter((key) => key in value);
        const [first, second] = present;
        if (first === undefined) {
          context.addIssue({
            code: "custom",
            message: `this ${spec.noun} has none of the keys ${listed}`,
            params: {
              code: "schema/missing-field",
              hint: rule,
            } satisfies RefinementParams,
          });
        } else if (second !== undefined) {
          context.addIssue({
            code: "custom",
            path: [second],
            message: `"${first}" and "${second}" cannot share one ${spec.noun}`,
            params: {
              code: "schema/several-types",
              // At whichever of the two the author wrote second, whatever their order in `types`.
              sameAs: first,
              at: "key",
              hint:
                spec.twoOfThem === undefined
                  ? rule
                  : `${rule} ${spec.twoOfThem}`,
            } satisfies RefinementParams,
          });
        } else {
          for (const { type, key } of ownOptions) {
            if (type === first || !(key in value)) continue;
            context.addIssue({
              code: "custom",
              path: [key],
              message: `"${key}" is an option of ${type}, not of ${first}`,
              params: {
                code: "schema/unknown-key",
                at: "key",
                hint: `Remove it, or use it with ${type}.`,
              } satisfies RefinementParams,
            });
          }
        }
      },
      // Only a map whose keys are all known and valid: an unknown key already has its own error.
      { when: (payload) => payload.issues.length === 0 },
    )
    .meta({
      oneOf: typeKeys.map((key) => ({ required: [key] })),
      ...(ownOptions.length === 0
        ? {}
        : {
            dependentRequired: Object.fromEntries(
              ownOptions.map(({ type, key }) => [key, [type]]),
            ),
          }),
    })
    .describe(spec.description);
  const schema =
    spec.id === undefined ? described : described.meta({ id: spec.id });
  // The refinement guarantees exactly one type key, which the object's own type cannot express.
  return schema as unknown as z.ZodType<
    OneKey<Types, Options, Own>,
    OneKeyInput<Types, Options, Own>
  >;
}

/** "a, b or c". */
export function listOf(words: readonly string[]): string {
  if (words.length < 2) return words.join("");
  return `${words.slice(0, -1).join(", ")} or ${words.at(-1) ?? ""}`;
}
