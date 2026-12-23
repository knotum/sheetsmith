# Text, math and gaps

Sheetsmith uses a small text grammar, not general Markdown or Typst source.
Use literal YAML block scalars (`|`) for paragraphs, lists and formulas.

## YAML and text

YAML is read as version 1.2. Anchors, aliases and tags are not allowed. Neither are
control characters other than line feeds (tabs are allowed only in block scalars),
backslashes or `$` in double quotes, or comments after unquoted text. Put text with
colons, `#`, quotes or LaTeX in a literal block scalar.

Supported text constructs are:

- Paragraphs separated by a blank line.
- Flat lists beginning with `- ` or `1. `.
- `**strong**`, `*emphasis*` and inline code in backticks.
- Inline `$math$` and display math on a line `$$ … $$`, or between two lines `$$`.
- Text gaps, references such as `[@period]`, and links such as `[text](https://…)`.

Backslash escapes ASCII punctuation: `\$`, `\*`, `\{` and `\\` are literal
characters. Every unescaped `$` delimits math. Markdown headings, HTML, tables,
images, Typst code and `_emphasis_` produce `text/*` errors with a line and column.

`result`, headings, captions, field labels and given values allow inline text only:
one paragraph, without lists or display math. Folded (`>`), plain and quoted
scalars join lines. Constructs that would lose their meaning when folded produce
`text/folded-scalar`; use `|` instead.

## Formulas

Formulas use LaTeX. KaTeX checks them in strict mode, and an additional check
restricts them to what the vendored mitex renderer supports. Unknown commands or
unbalanced braces produce `math/katex`.

Use `\unit{m/s}` for a thin space followed by an upright unit (including forms such
as `\unit{\sqrt{m}}`). Use `\num{2.50}` for a decimal number: input always uses a
point, and output uses the document language's separator. Invalid numbers produce
`math/num`. In decimal-comma locales, write `\num{2.50}`, not `2,50` or `2{,}50`
(`math/decimal-comma`). Keep a space after commas in lists, as in `x_{1, 2}`.
The characters `µ` and `μ` become `\mu` in math.

Formulas cannot define macros (`math/macro-definition`), contain comments
(`math/comment`; use `\%` for a percent sign), or set colours or font sizes
(`math/style`). This includes colour commands, colour macros and size switches
from `\tiny` to `\Huge`; the theme controls appearance.

Text commands such as `\text`, `\textrm`, `\textbf` and `\textit` accept plain text:
letters, digits, spaces and `. , ; : ! ? ( ) ' / + - =`. They cannot start with
`= `, `- ` or `+ `, or contain commands, braces, `<`, `>`, `µ` or `\num`
(`math/text`). Write `\text{if } x > 0`, keeping the math outside the text command.

Commands, environments and brackets that the print renderer does not set as written
produce `math/unsupported`, even if KaTeX shows them. This table names common ones and
what to write instead:

| Refused | Write |
| --- | --- |
| `\not` | the negated symbol, such as `\neq` or `\notin` |
| `\kern`, `\mkern`, `\hskip`, `\mskip` | `\,`, `\quad` or `\hspace{1em}` |
| `\fbox`, `\hbox`, `\raisebox` | `\text{…}` for words, `\boxed{…}` for a frame around math |
| `{a \atop b}` | `\substack{a \\ b}` |
| `\emph`, `\bold`, `\frak` | `\textit`, `\mathbf`, `\mathfrak` |
| `\xcancel`, `\overgroup` | `\cancel`, `\widehat` |
| `\bigl\lfloor x \bigr\rfloor` | `\left\lfloor x \right\rfloor` |
| `\left\lvert`, `\bigl\lvert` | <code>\left&#124;x\right&#124;</code> |
| `dcases` | `cases` |
| `align`, `gather`, `equation` | `align*`, `gather*`, `equation*`: the print has no equation numbers |
| `\hline`, and <code>&#124;</code> or `:` between the columns of `array` | columns without lines, such as `{cc}` |
| `{rcl}` for the columns of `array` | `aligned` for equations, or one array for each column with `\quad` in between |
| `\xrightarrow[below]{above}` | `\underset{below}{\xrightarrow{above}}` |
| `\\[1em]` | `\\` |

Some relations and shapes are refused because the default math font has no glyph for
them, such as `\Cup`, `\subseteqq` and `\bigstar`. The full list of results is
[support.json](../../src/math/support.json).

Switches such as `\bf` and `\over` need something after them in their group. The length
in `\hspace` must use pt, mm, cm, in or em. `\mathscr` accepts letters only.

An `array` with a single row needs `\\` at its end; without it, its columns print below
each other. For written addition, underline a row: `\underline{+\;45}`.

For a matrix with a line, set two arrays next to each other:

```latex
\left(\begin{array}{cc} 1 & 2 \\ 3 & 4 \end{array}\middle|\begin{array}{c} 5 \\ 6 \end{array}\right)
```

## Gaps and answers

Text gaps use `{{answer}}` or `{{answer | width=l}}`. Widths are `s`, `m` (default),
`l`, `line`, or a length such as `35mm`. Math gaps use `\gap{answer}` or
`\gap[width]{answer}` inside a formula; the answer is LaTeX in braces. Math widths
are `s`, `m`, `l` or a length, never `line`. Invalid math gap answers or widths
produce `math/gap-answer` or `math/gap-width`. Never put `{{…}}` inside math.

Gaps are blank in `write` and `compact`, filled and highlighted in `solution`, and
listed in `key`. A gap belongs to the nearest preceding part in its problem, or
to the problem before its first part. Side blocks follow left-column-first reading
order. A problem's `given` may contain gaps; the document's `given` and `lead`
cannot (`lint/gap-outside-problem`). Solutions, results, hints and mistakes cannot
contain gaps either (`lint/gap-in-solution`), nor can the caption of a figure in a
[side block](figures.md#rows-and-side-blocks) (`lint/gap-in-side-caption`).

Plain string fields such as titles, topics, tags, authors, figure alt text and
source credits are printed as written. Gap syntax there produces
`lint/gap-in-string`. Keep answers out of these fields, especially alt text and
metadata: they are included in student PDFs.

Text gaps use the theme's `field.gap-s`, `field.gap-m` and `field.gap-l` widths.
`line` uses the remaining line, at least `field.gap-s`, and moves following text
to the next line. In a given value it uses `field.gap-s`. Math slots are at least
`field.gap-math-min` (12 × 8 mm in the default theme), even in fractions and
exponents. Paragraphs and lists with gaps use at least `space.gap-line-pitch`
(8 mm by default). Gaps never wrap; one wider than its column fails with
`layout/oversize`.

See [commands and output](commands.md) for variants and
[developer context](../dev/architecture.md#student-output) for answer stripping.
