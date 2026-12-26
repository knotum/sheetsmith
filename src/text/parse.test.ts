/**
 * Contract: every author error names file, line, column, code and hint (docs/testing.md) - here for the text
 * grammar (spec: _Grammar (closed)_), in the loaded value: each construct, each escape, and each `text/*` error at
 * its offset. The fixtures `fixtures/invalid/text-*.yaml` place such errors in the file for every scalar style. The
 * expected trees are written by hand.
 */
import { describe, expect, it } from "vitest";

import type { BlockNode, InlineNode } from "./nodes.ts";
import { parseInlineText, parseText } from "./parse.ts";
import type { ParseOptions } from "./syntax.ts";

/**
 * Every gap of these values belongs to the part "p", and every reference names figure 1: what a reference names is
 * the resolver's (`src/ir/references.ts`), whose rows are in `test/ir.test.ts`.
 */
const options: ParseOptions = {
  gaps: { owner: "p" },
  references: () => ({ kind: "figure", printed: "Figure 1" }),
};

const t = (value: string): InlineNode => ({ type: "text", value });
const p = (...children: InlineNode[]): BlockNode => ({
  type: "paragraph",
  children,
});
const list = (ordered: boolean, ...items: InlineNode[][]): BlockNode => ({
  type: "list",
  ordered,
  items,
});
const math = (tex: string): InlineNode => ({ type: "math", tex });
const display = (tex: string): BlockNode => ({ type: "math_display", tex });
const gap = (answer: string, width = "m"): InlineNode => ({
  type: "gap",
  answer,
  width,
  owner: "p",
});

describe("the text grammar parses", () => {
  it.each<[string, string, BlockNode[]]>([
    ["a paragraph", "One line.", [p(t("One line."))]],
    ["a single line break as a space", "One  \n  two", [p(t("One two"))]],
    [
      "a blank line as a paragraph break",
      "One.\n \nTwo.",
      [p(t("One.")), p(t("Two."))],
    ],
    ["a list", "- one\n- two", [list(false, [t("one")], [t("two")])]],
    [
      "an ordered list that ends the paragraph before it",
      "Steps:\n1. one\n2. two",
      [p(t("Steps:")), list(true, [t("one")], [t("two")])],
    ],
    [
      "a list item over two lines, ended by a blank line",
      "- one\n  more\n\nAfter.",
      [list(false, [t("one more")]), p(t("After."))],
    ],
    [
      "strong and emphasis",
      "**a** and *b*",
      [
        p({ type: "strong", children: [t("a")] }, t(" and "), {
          type: "emph",
          children: [t("b")],
        }),
      ],
    ],
    [
      "emphasis inside strong",
      "**a *b***",
      [
        p({
          type: "strong",
          children: [t("a "), { type: "emph", children: [t("b")] }],
        }),
      ],
    ],
    ["an asterisk between spaces as text", "2 * 3", [p(t("2 * 3"))]],
    [
      "inline code, literal inside",
      "`a $b$ *c* {x} C:\\gap\\data`",
      [p({ type: "code", value: "a $b$ *c* {x} C:\\gap\\data" })],
    ],
    [
      "inline math, a backslash kept in it",
      String.raw`$x^2$ and $\$5$`,
      [p(math("x^2"), t(" and "), math(String.raw`\$5`))],
    ],
    [
      "display math on one line, ending the paragraph before it",
      "Before\n$$ a = b $$\nAfter",
      [p(t("Before")), display("a = b"), p(t("After"))],
    ],
    [
      "display math between two $$ lines",
      "$$\n\\frac{a}{b}\n$$",
      [display(String.raw`\frac{a}{b}`)],
    ],
    [
      "a gap, its answer trimmed",
      "{{ self-induction }}",
      [p(gap("self-induction"))],
    ],
    [
      "gap widths",
      "{{a | width=s}} {{b|width=line}} {{c | width = 30mm}}",
      [p(gap("a", "s"), t(" "), gap("b", "line"), t(" "), gap("c", "30mm"))],
    ],
    [
      "an escaped bar in a gap answer",
      String.raw`{{a \| b}}`,
      [p(gap("a | b"))],
    ],
    [
      "a reference",
      "see [@fig-a]",
      [
        p(t("see "), {
          type: "ref",
          target: "fig-a",
          kind: "figure",
          printed: "Figure 1",
        }),
      ],
    ],
    [
      "a link with emphasis in its text and brackets in its address",
      "[the *line*](https://example.org/a_(b))",
      [
        p({
          type: "link",
          url: "https://example.org/a_(b)",
          children: [t("the "), { type: "emph", children: [t("line")] }],
        }),
      ],
    ],
    [
      "a link whose address holds a $, before a list",
      "[a](https://example.org/$a)\n- b",
      [
        p({ type: "link", url: "https://example.org/$a", children: [t("a")] }),
        list(false, [t("b")]),
      ],
    ],
    [
      "brackets that are no link as text",
      "[0, 1] and [a]",
      [p(t("[0, 1] and [a]"))],
    ],
    [
      "literal brackets that emphasis closes over or crosses",
      "*in [0, 1)* and [a *b] c*",
      [
        p({ type: "emph", children: [t("in [0, 1)")] }, t(" and [a "), {
          type: "emph",
          children: [t("b] c")],
        }),
      ],
    ],
  ])("%s", (_, source, children) => {
    expect(parseText(source, options)).toEqual({
      ok: true,
      value: { type: "root", children },
    });
  });

  // Every ASCII punctuation character, one row each.
  it.each(Array.from("!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~"))(
    "the escape \\%s as the character itself",
    (char) => {
      expect(parseText(`a\\${char}b`, options)).toEqual({
        ok: true,
        value: { type: "root", children: [p(t(`a${char}b`))] },
      });
    },
  );

  it("an inline field as the content of its one paragraph", () => {
    expect(parseInlineText("**a** $b$", options)).toEqual({
      ok: true,
      value: {
        type: "root",
        children: [{ type: "strong", children: [t("a")] }, t(" "), math("b")],
      },
    });
  });
});

describe("the text grammar rejects", () => {
  it.each<[string, string, number, "text" | "inline"]>([
    ["text/unpaired-dollar", "a $x", 2, "text"],
    ["text/unpaired-dollar", "$$ a $ b $$", 5, "text"],
    ["text/unpaired-dollar", String.raw`$$ 5\$$`, 6, "text"],
    ["text/misplaced-display-math", "a $$x$$", 2, "text"],
    ["text/unclosed-display-math", "$$\nx", 0, "text"],
    ["text/unclosed", "**a", 0, "text"],
    ["text/unclosed", "a *b", 2, "text"],
    ["text/unclosed", "a `b", 2, "text"],
    ["text/unclosed", "{{a", 0, "text"],
    ["text/empty", "{{ }}", 0, "text"],
    ["text/empty", "a $ $", 2, "text"],
    ["text/empty", "- ", 0, "text"],
    ["text/backslash", String.raw`a \b`, 2, "text"],
    ["text/heading", "Text\n## Part", 5, "text"],
    ["text/heading", "Title\n===", 6, "text"],
    ["text/blockquote", "> quoted", 0, "text"],
    ["text/code-block", "```\ncode\n```", 0, "text"],
    ["text/code-block", "a ``b``", 2, "text"],
    ["text/table", "| a | b |", 0, "text"],
    ["text/table", "a | b\n--- | ---", 6, "text"],
    ["text/thematic-break", "a\n\n---", 3, "text"],
    ["text/link-definition", "[a]: https://example.org", 0, "text"],
    ["text/list-marker", "* item", 0, "text"],
    ["text/nested-list", "- a\n  - b", 6, "text"],
    ["text/list-number", "1. a\n3. b", 5, "text"],
    ["text/image", "![a](b.png)", 0, "text"],
    ["text/html", "a <b>c</b>", 2, "text"],
    ["text/raw-typst", "#set text(red)", 0, "text"],
    ["text/parameter", "[[g]]", 0, "text"],
    ["text/underscore", "an _emph_", 3, "text"],
    ["text/gap-option", "{{a | size=l}}", 6, "text"],
    ["text/gap-option", "{{a | width=s | width=l}}", 16, "text"],
    ["text/gap-width", "{{a | width=xl}}", 12, "text"],
    ["text/gap-answer", "{{$x$}}", 2, "text"],
    ["text/gap-in-code", "`{{6}}`", 1, "inline"],
    ["text/gap-in-code", "Run `x = \\gap{6}`", 9, "text"],
    ["text/gap-in-code", "Run `x =\n  \\gap [s]{6}`", 11, "text"],
    ["text/gap-in-math", "$v = {{s}}$", 5, "text"],
    ["text/gap-in-math", "$$\n\\{ {{a}}\n$$", 6, "text"],
    ["text/line-in-math", "For $x\n> 0$", 7, "text"],
    ["text/line-in-code", "Run `a\n- b`", 7, "text"],
    ["text/link-url", "[a](http://example.org)", 4, "text"],
    ["text/inside-link", "[see [@fig]](https://example.org)", 5, "text"],
    ["text/reference", "[@Fig]", 2, "text"],
    ["text/not-inline", "a\n\nb", 3, "inline"],
    ["text/not-inline", "a\n- b", 2, "inline"],
    ["text/not-inline", "$$x$$", 0, "inline"],
  ])("%s in %j at %i", (code, source, offset, textClass) => {
    const result =
      textClass === "text"
        ? parseText(source, options)
        : parseInlineText(source, options);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect({
      code: result.finding.code,
      offset: result.finding.offset,
    }).toEqual({ code, offset });
    expect(result.finding.hint.trim()).not.toBe("");
  });
});
