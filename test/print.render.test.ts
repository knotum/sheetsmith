/**
 * Contract (docs/specs/print.md): the hairline between problems never opens or closes a page (P-01), and a result
 * with formulas has one rule below all of it (P-02). Read from the lines each PDF draws, on A4 and Letter. A heading
 * that cannot stay with its part's first unit fails the build, and one that is parted from it on purpose does not
 * (P-05).
 *
 * The sheet for P-01 and P-02 is pairs of problems, each pair on a new page. The first problem of each pair is one line (7 mm) longer
 * than in the pair before, so its end moves past the foot of the page in steps smaller than the 10 mm above a
 * hairline: in some pair the hairline has no room although the problem has. The build would also fail on Typst's
 * warning if the layout did not settle.
 *
 * Mutation probe: drawing the hairline in the flow, as a block 10 mm below the problem, fails both papers at the
 * line above a header; drawing it whenever the page has room fails both at the line below a problem;
 * setting a result as `par(highlighted(…))` fails both at the result's rule.
 */
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, expect, it } from "vitest";

import { toolPaths } from "../src/paths.ts";
import { buildContent } from "../src/render/build.ts";
import { horizontalRules, textRuns } from "./pdf.ts";

const root = mkdtempSync(path.join(tmpdir(), "sheetsmith-print-"));
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

const PAIRS = 12;
const problem = (id: string, lines: number, end: string) => `
  - id: ${id}
    items:
      - part:
          id: ${id}-part
          prompt: Find both numbers.
          solution: [${"text: Step., ".repeat(lines)}text: Done.]
          result: $a = 2$, $b = \\frac{1}{2}$${end}`;
const pairs = Array.from(
  { length: PAIRS },
  (_, pair) =>
    problem(`long${pair}`, 22 + pair, "") +
    problem(`short${pair}`, 0, "\n      - break: [solution]"),
);

/** A problem whose part `id` is introduced by a heading and `text`; `rest` ends the part. */
const introduced = (id: string, text: string, rest: string) => `
  - id: ${id}-problem
    items:
      - text: ${text}
      - part: { id: ${id}, prompt: Decide., solution: Done., ${rest} }`;
const statements = (count: number) =>
  `work: { truefalse: [${"{ text: $1 + 1 = 2$, correct: true }, ".repeat(count)}] }`;

// `count` statements and a graph of `graph` mm just fit on a page with their introduction, one row or 5 mm more do not.
it.each([
  { paper: "a4", count: 28, graph: 230 },
  { paper: "letter", count: 25, graph: 210 },
] as const)(
  "$paper: a heading left alone before a part that fits on a page fails, unless it is meant",
  async ({ paper, count, graph }) => {
    const content = mkdtempSync(path.join(root, "introduced-"));
    cpSync(
      path.join(toolPaths.themes, "../fixtures/content/sheetsmith.config.yaml"),
      path.join(content, "sheetsmith.config.yaml"),
    );
    const write = (slug: string, problems: string[]) => {
      const folder = path.join(content, "documents", "physics", slug);
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        path.join(folder, "document.yaml"),
        `schema: 1\nkind: worksheet\ntitle: Rules\nsubject: physics\nlevel: { from: 8 }\ntopic: Rules\nproblems:${problems.join("")}\n`,
      );
    };
    const short = "Read this.";
    const fill = (height: number) =>
      `work: [{ graph: ${height}mm }, { lines: fill }]`;
    write("kept", [
      introduced("list", short, statements(count)),
      introduced("filled", short, fill(graph)),
      introduced(
        "broken",
        short,
        `page_break: [write, compact, solution], ${statements(count + 1)}`,
      ),
      introduced("long", "Read on. ".repeat(150), statements(count + 1)),
      introduced("split", short, "work: { lines: 60 }"),
    ]);
    write("parted", [
      introduced("list", short, statements(count + 1)),
      introduced("filled", short, fill(graph + 5)),
    ]);
    const report = await buildContent({
      cwd: content,
      variants: ["write", "compact", "solution", "key"],
      paper,
      png: false,
    });
    expect(
      report.diagnostics.map(({ code, message, location }) => [
        code,
        /part "\w+" does not fit in \w+ with/.exec(message)?.[0] ?? message,
        path.basename(path.dirname(location?.file ?? "")),
      ]),
    ).toEqual(
      ["list write", "filled write", "list compact", "list solution"].map(
        (at) => {
          const [part = "", variant = ""] = at.split(" ");
          return [
            "layout/oversize",
            `part "${part}" does not fit in ${variant} with`,
            "parted",
          ];
        },
      ),
    );
    expect(report.outputs).toHaveLength(5);
  },
);

it.each(["a4", "letter"] as const)(
  "%s: no hairline opens or closes a page, and one rule underlines a whole result with formulas",
  async (paper) => {
    const folder = path.join(root, "documents", "physics", "rules");
    mkdirSync(folder, { recursive: true });
    cpSync(
      path.join(toolPaths.themes, "../fixtures/content/sheetsmith.config.yaml"),
      path.join(root, "sheetsmith.config.yaml"),
    );
    writeFileSync(
      path.join(folder, "document.yaml"),
      `schema: 1\nkind: worksheet\ntitle: Rules\nsubject: physics\nlevel: { from: 8 }\ntopic: Rules\nproblems:${pairs.join("")}\n`,
    );
    const report = await buildContent({
      cwd: root,
      variants: ["solution"],
      paper,
      png: false,
    });
    expect(report.diagnostics).toEqual([]);
    const pdf = report.outputs[0]?.pdf ?? "";
    const rules = await horizontalRules(pdf);
    // The running header's rule is as long as a hairline between problems.
    const length = rules[0]?.width ?? 0;
    const marks = [
      ...(await textRuns(pdf)),
      ...rules.map((rule) => ({ ...rule, str: "" })),
    ].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
    const long = (mark: (typeof marks)[number] | undefined) =>
      mark?.str === "" && Math.abs(mark.width - length) < 0.1;
    const indices = (start: string) =>
      marks.flatMap(({ str }, index) => (str.startsWith(start) ? [index] : []));

    const headers = indices("Problem");
    expect(headers).toHaveLength(2 * PAIRS);
    // One long line right above each header: the running header's at the top of a page, else a hairline.
    for (const index of headers.slice(1)) {
      expect(long(marks[index - 1])).toBe(true);
      expect(long(marks[index - 2])).toBe(false);
    }
    // Every long line but the running header's has a problem's header right below it, so none closes a page.
    marks.forEach((mark, index) => {
      const opens = marks.findIndex(({ page }) => page === mark.page);
      if (!long(mark) || marks.slice(opens, index).every((m) => !long(m)))
        return;
      const next = marks[index + 1];
      expect(next?.page === mark.page && next.str).toMatch(/^Problem/);
    });

    const ends = indices("Done.");
    expect(ends).toHaveLength(2 * PAIRS);
    for (const end of ends) {
      const after = marks.slice(end + 1);
      // The first line longer than a fraction's bar.
      const at = after.findIndex(({ str, width }) => str === "" && width > 20);
      const texts = after.slice(0, at).filter(({ str }) => str !== "");
      // The whole result stands above its rule, from the numerator down to the denominator.
      expect(texts.map(({ str }) => str).join("")).toBe("1𝑎=2,𝑏=2");
      const { x = 0, width = 0 } = after[at] ?? {};
      expect(x).toBeCloseTo(Math.min(...texts.map((run) => run.x)), 0);
      // Typst leaves a little space beside a fraction, which belongs to the formula.
      const right = Math.max(...texts.map((run) => run.x + run.width));
      expect(x + width - right).toBeGreaterThanOrEqual(-0.1);
      expect(x + width - right).toBeLessThan(2);
    }
  },
);
