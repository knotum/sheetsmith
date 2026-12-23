/**
 * What the probe (`run.ts`) sends to the renderer: every command and environment the installed KaTeX defines, each
 * in formulas with arguments that fit it.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { SHARED_MACROS } from "../latex.ts";

/** What KaTeX declares about a function: how many arguments it takes, and of what kind (the optional ones first). */
interface FunctionSpec {
  readonly type: string;
  readonly numArgs: number;
  readonly numOptionalArgs: number;
  readonly argTypes?: readonly string[];
  readonly infix: boolean;
}

/** KaTeX's own tables, by command as written. */
interface KatexTables {
  readonly symbols: Readonly<Record<"math" | "text", object>>;
  readonly functions: Readonly<Record<string, FunctionSpec>>;
  readonly macros: Readonly<Record<string, unknown>>;
  readonly environments: object;
  readonly implicitCommands: object;
  readonly delimiters: ReadonlySet<string>;
}

/** The formulas of one command or environment. */
export interface Sample {
  readonly name: string;
  readonly kind: "commands" | "environments";
  /** It prints when this formula does. */
  readonly formula: string;
  /** The formula without the command, to see whether the command has an effect. */
  readonly without: string;
  /** With its optional argument in brackets, if it takes one. */
  readonly optional?: string;
  /** With nothing after it in its group. */
  readonly last?: string;
  /** With a longer argument, to see whether a brace or an arrow over it grows with it. */
  readonly wide?: string;
}

/** Where a delimiter stands: after a sizing command such as `\bigl`, or after `\left`, `\middle` or `\right`. */
export type DelimiterUse = "sized" | "left" | "middle" | "right";

/** The formulas of one delimiter in one use. */
export interface DelimiterSample {
  readonly name: string;
  readonly use: DelimiterUse;
  /** It prints when all of these do. */
  readonly formulas: readonly {
    readonly formula: string;
    /** The formula with the delimiter in its own size, to see whether it grows. */
    readonly without: string;
  }[];
}

/**
 * The tables of the installed KaTeX. It exports none of them, so its module is loaded a second time with one more
 * export; a KaTeX that renames a table fails here with a syntax error instead of leaving names out.
 */
async function katexTables(): Promise<KatexTables> {
  const source = readFileSync(
    fileURLToPath(import.meta.resolve("katex")),
    "utf8",
  );
  const code = `${source}\nexport const tables = { symbols, functions, macros, environments, implicitCommands, delimiters };\n`;
  const { tables } = (await import(
    `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
  )) as { tables: KatexTables };
  return tables;
}

/** A command an author can write; `\\cdleft` and names with an `@` are KaTeX's own. */
const COMMAND = /^\\(?:[A-Za-z]+|[^A-Za-z@])$/;

/** A value for each kind of argument KaTeX declares; any other argument is a letter. */
const ARGUMENTS: Readonly<Record<string, string>> = {
  color: "red",
  size: "1em",
  url: "https://example.org",
  text: "pq",
  hbox: "pq",
};

/** The same formula for several commands, `NAME` standing for the command. */
const each = (
  names: string,
  formula: string,
  without: string,
): Record<string, Partial<Sample>> =>
  Object.fromEntries(
    names
      .split(" ")
      .map((name) => [
        name,
        { formula: formula.replace("NAME", () => name), without },
      ]),
  );

/**
 * The commands whose arguments KaTeX's tables do not describe, or whose effect needs another formula to show. The
 * probe stops when a command is missing here (`run.ts`).
 */
const COMMAND_SAMPLES: Readonly<Record<string, Partial<Sample>>> = {
  ...each(
    "\\left \\right",
    String.raw`a\left(\frac{x}{y}\right)b`,
    String.raw`a(\frac{x}{y})b`,
  ),
  ...each(
    "\\middle",
    String.raw`\left(\frac{x}{y}\middle|z\right)`,
    String.raw`\left(\frac{x}{y}|z\right)`,
  ),
  ...each("\\begin \\end", String.raw`\begin{matrix}x\\y\end{matrix}`, "xy"),
  ...each(
    "\\hline \\hdashline",
    String.raw`\begin{array}{c}x\\NAME y\end{array}`,
    String.raw`\begin{array}{c}x\\y\end{array}`,
  ),
  ...each("\\bgroup \\egroup", String.raw`a\bgroup x\egroup b`, "axb"),
  ...each("\\limits", String.raw`\int\limits_x^y`, String.raw`\int_x^y`),
  ...each(
    "\\nolimits",
    String.raw`\displaystyle\sum\nolimits_x^y`,
    String.raw`\displaystyle\sum_x^y`,
  ),
  ...each("\\displaystyle", String.raw`\displaystyle\sum_x^y`, "\\sum_x^y"),
  ...each(
    "\\textstyle",
    String.raw`\frac{\textstyle x}{y}`,
    String.raw`\frac{x}{y}`,
  ),
  ...each("\\mathop", String.raw`a\mathop{x}\limits_y b`, "ax_yb"),
  ...each("\\mathopen \\mathclose", "aNAME{+}b", "a+b"),
  ...each("\\mkern \\mskip", "aNAME18mu b", "ab"),
  ...each("\\hspace", String.raw`a\hspace{1em}b`, "ab"),
  ...each("\\tmspace", String.raw`a\tmspace+{3mu}{.1667em}b`, "ab"),
  ...each("\\TextOrMath", String.raw`\TextOrMath{x}{y}`, "xy"),
  ...each("\\genfrac", String.raw`\genfrac(){1pt}{0}{x}{y}`, "xy"),
  // A size of its own shows where the plain command has another one.
  ...each(
    "\\tfrac",
    String.raw`\displaystyle\tfrac{x}{y}`,
    String.raw`\displaystyle\frac{x}{y}`,
  ),
  ...each(
    "\\tbinom",
    String.raw`\displaystyle\tbinom{x}{y}`,
    String.raw`\displaystyle\binom{x}{y}`,
  ),
  ...each("\\dfrac \\cfrac", "NAME{x}{y}", String.raw`\frac{x}{y}`),
  ...each("\\dbinom", "NAME{x}{y}", String.raw`\binom{x}{y}`),
  ...each(
    "\\smallint",
    String.raw`\displaystyle\smallint x`,
    String.raw`\displaystyle\int x`,
  ),
  // A height or a width that is not drawn shows in the brackets around it.
  ...each(
    "\\phantom \\hphantom \\vphantom",
    String.raw`\left(NAME{\frac{x}{y}}z\right)`,
    String.raw`\left(z\right)`,
  ),
  ...each("\\substack", String.raw`\substack{x\\y}`, "xy"),
  ...each("\\Set \\set \\Braket", "aNAME{x|y}b", "ax|yb"),
  ...each("\\verb", String.raw`a\verb|x|b`, "axb"),
  ...each("\\char", String.raw`a\char"41 b`, "ab"),
  // KaTeX has only capitals in these alphabets.
  ...each("\\mathbb \\Bbb \\mathcal \\mathscr", "aNAME{D}b", "aDb"),
  "\\cal": { formula: String.raw`a\cal D`, without: "aD" },
  "\\\\": { optional: String.raw`x\\[1em]y` },
  "\\smash": {
    formula: String.raw`\left(\smash{\frac{x}{y}}z\right)`,
    without: String.raw`\left(\frac{x}{y}z\right)`,
    optional: String.raw`a\smash[b]{x}b`,
  },
};

/** What follows `\begin{…}`, and the body of the environments that do not take `x & y \\ z & w`. */
const ENVIRONMENT_ARGUMENTS: Readonly<Record<string, string>> = {
  array: "{cc}",
  darray: "{cc}",
  subarray: "{c}",
  alignat: "{1}",
  "alignat*": "{1}",
  alignedat: "{1}",
};
const ENVIRONMENT_BODIES: Readonly<Record<string, string>> = {
  subarray: String.raw`x\\z`,
  gather: String.raw`x\\z`,
  "gather*": String.raw`x\\z`,
  gathered: String.raw`x\\z`,
  equation: "x",
  "equation*": "x",
  CD: "x @>y>> z",
};

/** The sample of every command and environment KaTeX defines, and of the shared macros. */
export async function samples(): Promise<Sample[]> {
  const { symbols, functions, macros, environments, implicitCommands } =
    await katexTables();
  const commands = new Set(
    [
      symbols.math,
      symbols.text,
      functions,
      macros,
      implicitCommands,
      SHARED_MACROS,
    ]
      .flatMap((table) => Object.keys(table))
      .filter((name) => COMMAND.test(name)),
  );
  return [
    ...[...commands].map((name) =>
      commandSample(
        name,
        functions[name],
        { ...macros, ...SHARED_MACROS }[name],
      ),
    ),
    ...Object.keys(environments).map((name): Sample => {
      const body = ENVIRONMENT_BODIES[name] ?? String.raw`x&y\\z&w`;
      return {
        name,
        kind: "environments",
        formula: `\\begin{${name}}${ENVIRONMENT_ARGUMENTS[name] ?? ""}${body}\\end{${name}}`,
        without: body.replace(/[^a-z]/g, ""),
      };
    }),
  ];
}

/** The sample of the command `name` from what KaTeX declares about it, but for what `COMMAND_SAMPLES` says. */
function commandSample(
  name: string,
  spec: FunctionSpec | undefined,
  macro: unknown,
): Sample {
  const optional = spec?.numOptionalArgs ?? 0;
  const argument = (index: number) =>
    ARGUMENTS[spec?.argTypes?.[index] ?? ""] ?? "xyzuvw".charAt(index);
  const values =
    spec?.type === "delimsizing"
      ? []
      : Array.from(
          { length: spec?.numArgs ?? macroArguments(macro) },
          (_, index) => argument(optional + index),
        );
  const args =
    spec?.type === "delimsizing"
      ? "("
      : values.map((value) => `{${value}}`).join("");
  const space = args === "" && /[A-Za-z]$/.test(name) ? " " : "";
  return {
    name,
    kind: "commands",
    ...(spec?.infix === true
      ? { formula: `{x${name}${args}${space}y}`, without: "{xy}" }
      : { formula: `a${name}${args}${space}b`, without: `a${args}b` }),
    ...(optional > 0
      ? { optional: `a${name}[${argument(0)}]${args}b` }
      : undefined),
    last: `y{x${name}}`,
    ...(values.length === 1
      ? { wide: `a${name}{${values.join("").repeat(6)}}b` }
      : undefined),
    ...COMMAND_SAMPLES[name],
  };
}

/** How many arguments a macro of KaTeX takes; in its text, `##` is a literal # of a colour. */
function macroArguments(macro: unknown): number {
  if (typeof macro !== "string") return 0;
  return Math.max(
    0,
    ...[...macro.matchAll(/(?<!#)#(\d)/g)].map(([, number]) => Number(number)),
  );
}

/** Content taller than any sizing command, so that a delimiter around it has to grow. */
const TALL = String.raw`\frac{\frac{x}{x}}{\frac{x}{x}}`;

/** `\left` with `name`, closed by `closing`, around content that makes it grow. */
export const leftSample = (
  name: string,
  closing: string,
): DelimiterSample["formulas"][number] => ({
  formula: `\\left${name} ${TALL}\\right${closing} `,
  // Typst sizes brackets that belong together by itself, so here the closing one comes first.
  without: `${closing === "." ? "" : closing} ${TALL}${name} `,
});

/** Every delimiter KaTeX accepts, by the character or command as written, in every use. */
export async function delimiterSamples(): Promise<DelimiterSample[]> {
  const { functions, macros, delimiters } = await katexTables();
  const sizing = Object.keys(functions).filter(
    (name) => functions[name]?.type === "delimsizing",
  );
  // `\lang` and `\uarr` are other names of a delimiter.
  const names = [
    ...delimiters,
    ...Object.keys(macros).filter((name) =>
      delimiters.has(String(macros[name])),
    ),
  ];
  return names.flatMap((name): DelimiterSample[] => [
    {
      name,
      use: "sized",
      formulas: sizing.map((command) => ({
        formula: `a${command}${name} b`,
        without: `a${name} b`,
      })),
    },
    { name, use: "left", formulas: [leftSample(name, ".")] },
    {
      name,
      use: "middle",
      formulas: [
        {
          formula: String.raw`\left.${TALL}\middle${name} ${TALL}\right.`,
          without: `${TALL}${name} ${TALL}`,
        },
      ],
    },
    {
      name,
      use: "right",
      formulas: [
        {
          formula: String.raw`\left.${TALL}\right${name} `,
          without: `${TALL}${name} `,
        },
      ],
    },
  ]);
}
