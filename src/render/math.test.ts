/**
 * Contract "Nothing silently lost" (docs/testing.md): a theme whose math font Typst cannot use fails with
 * `render/missing-font` at its `font.math` token, before Typst runs (slice B1). The rows read the real font files of
 * the default theme's `fonts/`; only the token changes. Expected messages are written by hand. The rows below them put
 * a temporary copy of the math font without its `MATH` table before the real one, as a theme that extends `default` can.
 */
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

import { checkContent } from "../check.ts";
import { loadTheme, type Theme } from "../theme/load.ts";
import { mathFontDiagnostic } from "./math.ts";

const loaded = loadTheme("default", ".", { file: "", line: 1, column: 1 });
if (!loaded.ok) throw new Error("the default theme does not load");
const theme = loaded.value;

const withMathFont = (family: string): Theme => ({
  ...theme,
  tokens: { ...theme.tokens, font: { ...theme.tokens.font, math: family } },
});

it.each([
  ["Libertinus Math", undefined],
  ["Source Sans 3", "has no OpenType MATH table"],
  ["No Such Math", "is not in the theme's fonts/"],
])("font.math %j: %s", (family, message) => {
  const diagnostic = mathFontDiagnostic(withMathFont(family));
  if (message === undefined) {
    expect(diagnostic).toBeUndefined();
    return;
  }
  expect(diagnostic).toMatchObject({
    code: "render/missing-font",
    message: expect.stringContaining(message) as string,
    location: {
      file: path.join(theme.dir, "tokens.json"),
      line: 8,
      column: 74,
    },
  });
});

// Which of two files of one family Typst 0.15.1 takes for a formula, as `typst compile` showed for these copies: it
// looks for an upright face of weight 450 and takes the first of two equally near, so 500 hides default's 400. Inside
// `**` it looks for weight 750, inside `*` for an italic face before an oblique one; a heading's own weight does not
// count, and the key sets a gap's answer without the emphasis around the formula. Each worksheet is checked with the
// same theme, and only one whose formula needs the copy fails, with the style that makes Typst take the copy.
const heading = "heading: Find $x$";
const plain = "text: 'Solve $x = 1$.'";
const bold = "text: 'Solve **now $x = 1$**.'";
const italic = "text: 'Solve *now $x = 1$*.'";
const boldItalic = "text: 'Solve ***$x = 1$***.'";
const boldGap = String.raw`text: 'Solve **$x = \gap{1}$**.'`;
const items = [heading, plain, bold, italic, boldItalic, boldGap];

const UPRIGHT = 0x40;
const ITALIC = 0x01;
const OBLIQUE = 0x200;

/** The real math font as a font of this weight and `fsSelection`, by default without a `MATH` table. */
function copyOf(weight: number, selection: number, math = false): Buffer {
  const font = readFileSync("themes/default/fonts/LibertinusMath-Regular.otf");
  const record = (tag: string) => font.indexOf(tag, 12, "latin1");
  if (!math) font.write("MATX", record("MATH"), "latin1");
  const os2 = font.readUInt32BE(record("OS/2") + 8);
  font.writeUInt16BE(weight, os2 + 4);
  font.writeUInt16BE(selection, os2 + 62);
  return font;
}

it.each([
  { copy: "regular", fonts: [copyOf(400, UPRIGHT)], hidden: items, where: "" },
  { copy: "medium", fonts: [copyOf(500, UPRIGHT)], hidden: items, where: "" },
  {
    copy: "bold",
    fonts: [copyOf(700, UPRIGHT)],
    hidden: [bold, boldItalic, boldGap],
    where: " in bold text",
  },
  {
    copy: "italic",
    fonts: [copyOf(400, ITALIC)],
    hidden: [italic, boldItalic],
    where: " in italic text",
  },
  {
    copy: "regular (beside a bold one with the table)",
    fonts: [copyOf(400, UPRIGHT), copyOf(700, UPRIGHT, true)],
    hidden: [heading, plain, italic, boldGap],
    where: "",
  },
  {
    copy: "oblique (beside an italic one with the table)",
    fonts: [copyOf(400, OBLIQUE), copyOf(400, ITALIC, true)],
    hidden: [],
    where: "",
  },
])(
  "a nearer $copy math font without a MATH table fails only $hidden",
  ({ fonts, hidden, where }) => {
    const root = mkdtempSync(path.join(tmpdir(), "sheetsmith-math-"));
    const write = (file: string, data: string | Buffer) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), data);
    };
    try {
      for (const [index, font] of fonts.entries()) {
        write(`theme/fonts/Copy${index}.otf`, font);
      }
      write("theme/tokens.json", '{ "extends": "default" }');
      write(
        "sheetsmith.config.yaml",
        readFileSync(
          "fixtures/render/missing-font/sheetsmith.config.yaml",
          "utf8",
        ),
      );
      const failing = items.filter((item) => {
        write(
          "documents/physics/sheet/document.yaml",
          `schema: 1\nkind: worksheet\ntitle: Sheet\nsubject: physics\nlevel: { from: 8 }\ntopic: Fonts\nproblems:\n  - id: one\n    items:\n      - ${item}\n`,
        );
        const { diagnostics } = checkContent({ cwd: root });
        if (diagnostics.length === 0) return false;
        expect(diagnostics).toMatchObject([
          {
            code: "render/missing-font",
            message: expect.stringMatching(
              `cannot set formulas${where}$`,
            ) as string,
          },
        ]);
        return true;
      });
      expect(failing).toEqual(hidden);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
