/**
 * Spec, slice B5 _Tests_ "lint/sentinel rows" (spec: _Figures_, E-11): what a styled figure may write, found at the
 * value in the SVG, and what the substitution writes in its place. Every SVG and every expected value is written here
 * by hand; the theme's values are the default theme's, copied from its tokens.json. That a figure with `styled: false`
 * is not linted but still substituted is shown by the fixture `sketches` (plain.svg) and its render test.
 */
import { expect, it } from "vitest";

import { sentinelFindings, substituteSentinels } from "./sentinels.ts";

it.each([
  {
    row: "a fill that is no sentinel",
    svg: '<rect fill="#c2410c"/>',
    found: ["#c2410c"],
  },
  {
    row: "a stroke in a style attribute",
    svg: '<line style="stroke-width: 1; stroke: red"/>',
    found: ["red"],
  },
  {
    row: "a colour in a style sheet",
    svg: "<style>.a { fill: #ff00f1; } .b { stroke: #123456 }</style>",
    found: ["#123456"],
  },
  {
    row: "a font family that is no sentinel",
    svg: '<text font-family="Arial">x</text>',
    found: ["Arial"],
  },
  {
    row: "a fallback family after a sentinel",
    svg: "<text font-family=\"SS-Body, 'Comic Neue'\">x</text>",
    found: ["'Comic Neue'"],
  },
  {
    row: "a font shorthand",
    svg: '<text style="font: bold 9px/1.2 Arial">x</text>',
    found: ["Arial"],
  },
  {
    row: "a gradient's fallback colour",
    svg: '<rect fill="url(#g) blue"/>',
    found: ["blue"],
  },
  {
    row: "currentColor",
    svg: '<rect stroke="currentColor"/>',
    found: ["currentColor"],
  },
  {
    row: "sentinels in any case",
    svg: '<rect fill="#FF00F2" stroke="#ff00F4"/><text font-family="ss-MATH">x</text>',
    found: [],
  },
  {
    row: "none and white",
    svg: '<rect fill="none" stroke="#FFFFFF"/><rect fill="#ffffff"/>',
    found: [],
  },
  {
    row: "a gradient and inherit",
    svg: '<rect fill="url(#g)" stroke="inherit"/>',
    found: [],
  },
  {
    row: "quotes written as references, and a keyword size",
    svg: '<text style="font-family: &quot;SS-Body&quot;; fill: red">x</text><text style="font: italic large SS-Math">y</text>',
    found: ["red"],
  },
  {
    row: "an entity, whose text the lint cannot read",
    svg: "<!DOCTYPE svg [<!ENTITY r '<rect fill=\"red\"/>'>]><svg>&r;</svg>",
    found: ["<!ENTITY"],
  },
  {
    row: "a colour outside a paint property",
    svg: '<rect id="ff" data-fill="red"/><text>#c2410c</text>',
    found: [],
  },
])("lint: $row", ({ svg, found }) => {
  const findings = sentinelFindings(svg);
  expect(findings.map(({ code }) => code)).toEqual(
    found.map(() => "lint/sentinel"),
  );
  expect(findings.map(({ offset }) => offset)).toEqual(
    found.map((value) => svg.indexOf(value)),
  );
});

const defaultTheme = {
  colours: new Map([
    ["#ff00f1", "#111111"],
    ["#ff00f2", "#1f5fbf"],
    ["#ff00f3", "#c2410c"],
    ["#ff00f5", "#111111"],
    ["#ff00f4", "#999999"],
  ]),
  families: new Map([
    ["ss-body", "Source Sans 3"],
    ["ss-math", "Libertinus Math"],
  ]),
};

it.each([
  {
    row: "colours in attributes, in any case",
    svg: '<svg><rect fill="#FF00F2" stroke="#ff00f4"/></svg>',
    staged: '<svg><rect fill="#1f5fbf" stroke="#999999"/></svg>',
  },
  {
    row: "a family in an attribute, quoted",
    svg: '<svg font-family="SS-Body"><text>l</text></svg>',
    staged: "<svg font-family=\"'Source Sans 3'\"><text>l</text></svg>",
  },
  {
    row: "a style attribute and a style sheet",
    svg: "<svg font-family=\"ss-body\"><style>.a { fill: #ff00f3 }</style><text style='font-family: SS-Math; fill: #ff00f1'>φ</text></svg>",
    staged:
      "<svg font-family=\"'Source Sans 3'\"><style>.a { fill: #c2410c }</style><text style='font-family: \"Libertinus Math\"; fill: #111111'>φ</text></svg>",
  },
  {
    row: "the body family for text that names none",
    svg: "<svg><text>m</text></svg>",
    staged: "<svg font-family=\"'Source Sans 3'\"><text>m</text></svg>",
  },
  {
    row: "a family between quotes written as references",
    svg: '<svg><text style="font-family: &quot;SS-Body&quot;; fill: #ff00f1">x</text></svg>',
    staged:
      '<svg font-family="\'Source Sans 3\'"><text style="font-family: &quot;Source Sans 3&quot;; fill: #111111">x</text></svg>',
  },
  {
    row: "a sentinel outside a declaration, left as it is",
    svg: '<svg font-family="Arial"><text id="ss-body">#ff00f1</text></svg>',
    staged: '<svg font-family="Arial"><text id="ss-body">#ff00f1</text></svg>',
  },
  {
    row: "the text colour for paint a styled figure leaves to SVG's default",
    styled: true,
    svg: '<svg font-family="SS-Body"><rect/><text>x</text></svg>',
    staged:
      '<svg fill="#111111" font-family="\'Source Sans 3\'"><rect/><text>x</text></svg>',
  },
  {
    row: "a styled figure's own root fill, kept",
    styled: true,
    svg: '<svg style="fill: #ff00f2"><rect/></svg>',
    staged: '<svg style="fill: #1f5fbf"><rect/></svg>',
  },
  {
    row: "no default paint in a figure with styled: false",
    svg: "<svg><rect/></svg>",
    staged: "<svg><rect/></svg>",
  },
])("substitution: $row", ({ svg, staged, styled = false }) => {
  expect(substituteSentinels(svg, defaultTheme, styled)).toBe(staged);
});
