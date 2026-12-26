<!-- Generated from the zod schemas by `just schema`. Do not edit; see docs/specs/field-reference.md. -->

# Field reference

Every key you can write in the config and in a document. For a first sheet and for examples, start with [authoring](authoring.md).

**Config and document.** The config holds the settings of all documents in the folder. A document can set `lang`, `license`, `publish` and `header_fields` itself; its value then replaces the config's. All other keys belong to one of the two files only. An unknown key is an error.

For example, `header_fields: [name, date]` in the config prints that fill-in line on every student sheet, and `header_fields: []` in one document hides the line there. `lang` can be `de` or `en`, also with a region such as `de-CH`.

**Use** says when to write a key:

- `required`: always, wherever its map is written.
- `choose one`: exactly one of the keys marked so in the table.
- `only with` another key: an option of that key, an error without it.
- `required with` another key: write both or neither.
- `default`: the value that applies without the key.
- `optional`: may be left out. If something else applies then, the meaning says so.

**Value** says what to write. A `length` is a number above 0 with its unit, such as `40mm` or `4.5cm`. A `string` has at least one character; one that _may be empty_ can also be `''`. Quote a string that YAML would read as something else, such as `'2.50'`. Where the meaning says _inline text_, and in blocks of text, you can use [formulas and markup](text-math.md). `check` also tests rules between fields, which the meaning or the guide names.

## Contents

- [Config](#config)
  - [Suffixes](#suffixes)
- [Document](#document)
  - [Level](#level)
  - [Param](#param)
  - [Given value](#given-value)
  - [Problem](#problem)
  - [Item](#item)
    - [Part](#part)
      - [Work field](#work-field)
        - [Canvas](#canvas)
        - [Table to fill in](#table-to-fill-in)
        - [Choice](#choice)
        - [Statement](#statement)
      - [Solution block](#solution-block)
      - [Answer](#answer)
    - [Figure](#figure)
      - [Plot](#plot)
        - [Horizontal axis](#horizontal-axis)
        - [Vertical axis](#vertical-axis)
        - [Plot line](#plot-line)
        - [Plot point](#plot-point)
    - [Figure in a row or side block](#figure-in-a-row-or-side-block)
    - [Side block](#side-block)
      - [Side item](#side-item)
    - [Table](#table)
    - [Note](#note)
    - [Word bank](#word-bank)
    - [Code listing](#code-listing)

## Config

The file `sheetsmith.config.yaml` at the content root. `publish` is reserved for a later publishing command and does not limit `build`.

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `tool` | required | string | The exact Sheetsmith version this content repository is written for, such as 0.1.0. Any other version refuses to run it. |
| `theme` | default `default` | string | A built-in theme name such as default, or the path of a theme directory such as ./themes/school. |
| `lang` | default `en` | string | The default language of documents: a BCP 47 tag such as en or de-CH. |
| `paper` | default `a4` | `a4` or `letter` | Paper size: a4 or letter. |
| `license` | optional | string | The default content licence: an SPDX id such as CC-BY-NC-SA-4.0, or proprietary. |
| `publish` | default `[]` | list of `write`, `compact`, `solution` or `key` | Variants copied to the publish directory unless a document says otherwise: write, compact, solution, key. [] publishes nothing. |
| `header_fields` | optional | list of `name`, `date` or `class` | The fill-in line on page 1 of write and compact: a list of name, date, class, printed in this order; [] hides the line. Without the key the theme token header.fields applies. |
| `subjects` | required | map from your keys to map from your keys to string | The subjects of this repository. Each key is a folder under documents/ (lower case, digits and hyphens) and maps to its name per language, such as physics: `{ en: Physics, de: Physik }`. |
| `suffixes` | optional | [Suffixes](#suffixes) | Choose file name suffixes that differ even when case is ignored. The defaults for write, compact, solution and key are '', -compact, -solution and -key. |

More in the [guide](authoring.md#content-root-and-config).

### Suffixes

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `write` | default `''` | string (may be empty) | File name suffix of this variant (`<slug><suffix>.pdf`): letters, digits, `.`, `_` and `-`, or ''. |
| `compact` | default `-compact` | string (may be empty) | File name suffix of this variant (`<slug><suffix>.pdf`): letters, digits, `.`, `_` and `-`, or ''. |
| `solution` | default `-solution` | string (may be empty) | File name suffix of this variant (`<slug><suffix>.pdf`): letters, digits, `.`, `_` and `-`, or ''. |
| `key` | default `-key` | string (may be empty) | File name suffix of this variant (`<slug><suffix>.pdf`): letters, digits, `.`, `_` and `-`, or ''. |

## Document

The file `documents/<subject>/<slug>/document.yaml`. `level`, `difficulty`, `duration`, `tags`, `params` and `meta` are stored but not printed. `publish` and `default_variant` are reserved for a later publishing command.

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `schema` | required | `1` | The format version: 1. Every document starts with schema: 1. |
| `kind` | required | `worksheet` | The document type: worksheet. More kinds come with later versions of the format. |
| `lang` | optional | string | The document's language: a BCP 47 tag such as en or de-CH. Default: the config's lang. |
| `title` | required | string | The title, printed as written; also the PDF's title. |
| `subject` | required | string | The subject: a key of the config's subjects, equal to the subject folder the document lies in. |
| `level` | required | [Level](#level) or `uni` | The target level: `{ from: 9 }`, `{ from: 9, to: 10, school: … }` in school years, or uni. |
| `topic` | required | string | The topic, printed in the running header. |
| `unit` | optional | string | An optional third eyebrow segment, such as "Optics". |
| `difficulty` | optional | `basic`, `standard` or `advanced` | For filtering: basic, standard or advanced. |
| `duration` | optional | whole number (at least 1) | The expected working time in whole minutes. |
| `tags` | optional | list of string | Search terms, as a list of text. |
| `authors` | optional | list of string | The authors' names for the credits line, as a list. |
| `license` | optional | string | The content licence: an SPDX id such as CC-BY-NC-SA-4.0, or proprietary. Default: the config's license. |
| `publish` | optional | list of `write`, `compact`, `solution` or `key` | Variants copied to the publish directory: write, compact, solution, key. Default: the config's publish; [] publishes nothing. |
| `default_variant` | optional | `write` or `compact` | The student variant a download page offers first: write (the default) or compact. |
| `header_fields` | optional | list of `name`, `date` or `class` | The fill-in line on page 1 of write and compact: a list of name, date, class, printed in this order; [] hides the line. Default: the config's, else the theme's. |
| `params` | optional | map from your keys to [Param](#param) | Named values for figure scripts and lint: name: `{ value: "2.50", unit: m }`. A name starts with a letter and holds letters, digits and _. |
| `lead` | optional | string | An intro paragraph below the title. Write it as a block scalar (lead: \|). |
| `given` | optional | list of [Given value](#given-value) | Given values: a list of `{ label, value }` (inline text each). |
| `meta` | optional | map from your keys to any value | Free data for other tools; rendering ignores it. |
| `max_pages` | optional | map with `write`, `compact`, `solution` or `key`: whole number (at least 1) | The most pages a variant may have, each a whole number of at least 1: `{ write: 2, compact: 1 }`. The build of a variant with more pages fails. |
| `problems` | choose one | list (at least 1) of [Problem](#problem) | Numbered problems, each `{ id, items }`. Use either problems or items. |
| `items` | choose one | list (at least 1) of [Item](#item) | Shorthand for a single problem without a header: its blocks and parts. Use either problems or items. |

More in the [guide](authoring.md#documents-problems-and-parts).

### Level

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `from` | required | whole number (at least 1) | The first school year, such as 9. |
| `to` | optional | whole number (at least 1) | The last school year, if more than one, such as 10; not less than from. |
| `school` | optional | string | The kind of school, if it matters. It is not printed. |

### Param

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `value` | required | string | The value as text, so its digits stay as written: quote numbers, "2.50". |
| `unit` | optional | string | Its unit, such as m. |

### Given value

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `label` | required | string | What is given, such as Length (inline text). |
| `value` | required | string | Its value, such as 1.0 m (inline text). |

### Problem

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `id` | required | string | The problem's stable key: lower case letters, digits and single hyphens, unique in the document. main is reserved. |
| `title` | optional | string | Shown after the number: "Problem 1 · Rod pendulum". |
| `source` | optional | string | Attribution, right-aligned in the problem header (printed as written). |
| `given` | optional | list of [Given value](#given-value) | Given values: a list of `{ label, value }` (inline text each). |
| `items` | required | list (at least 1) of [Item](#item) | Blocks and parts in reading order: text, heading, break, part, figure, figures, side, table, note, wordbank, code. Context between two parts is a text item between them. |

More in the [guide](authoring.md#documents-problems-and-parts).

### Item

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `text` | choose one | string | A text block: paragraphs, lists and display math. Write it as a block scalar (text: \|). |
| `heading` | choose one | string | A sub-heading inside the problem (inline text). |
| `break` | choose one | list of `write`, `compact`, `solution` or `key` | A page break in the listed variants: write, compact, solution, key; [] breaks in every variant. |
| `part` | choose one | [Part](#part) | A part (a, b, c) of the problem: id and prompt, optionally work, solution and result. |
| `figure` | choose one | [Figure](#figure) | A numbered figure, centred: src and alt for an image file, with source and license, or plot and alt for a coordinate system drawn from numbers; optionally id, caption and width, and styled for a file. |
| `figures` | choose one | list (2 to 3) of [Figure in a row or side block](#figure-in-a-row-or-side-block) | Two or three figures side by side, bottom-aligned, each with its caption below it: a list of figures (src or plot, alt, …). |
| `side` | choose one | [Side block](#side-block) | A figure beside text, in two columns: `{ figure, items, ratio, position }`. The block is printed on one page. |
| `table` | choose one | [Table](#table) | A numbered table whose head repeats on every page it spans: `{ id, head, rows, caption, align, widths, transpose }`; head and rows are required. Cells are strings: quote numbers, "1.0". |
| `note` | choose one | [Note](#note) | A highlighted box: `{ id, kind, title, text }`; kind and text are required. A note cannot be referred to. |
| `wordbank` | choose one | [Word bank](#word-bank) | A box of words to choose from: `{ words }`. Everything in it is printed for students; it takes nothing from the gaps. |
| `code` | choose one | [Code listing](#code-listing) | Printed code to read: `{ id, language, body, caption, numbers }`; body is required. A listing cannot be referred to. |

More in the [guide](authoring.md#documents-problems-and-parts).

### Part

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `id` | required | string | The part's stable key, never its label letter: the letters follow the order of the parts. Lower case letters, digits and single hyphens, unique in the document. |
| `prompt` | required | string | The task text; it may hold gaps (`{{answer}}`). Write it as a block scalar (prompt: \|). |
| `work` | optional | [Work field](#work-field) or list (at least 1) of [Work field](#work-field) | Writing space of the part: one field such as `{ lines: 4 }` or `{ squares: 40mm }`, or a list of them. Only the last may be fill. |
| `solution` | optional | string or list (at least 1) of [Solution block](#solution-block) | The worked solution, shown only in the solution variant: text (solution: \|) or a list of text, heading, figure, figures, table, note and code blocks. Required unless the part has a gap or a choices, truefalse or matching field. |
| `result` | optional | string | The final line, highlighted in the solution variant and listed in the key (inline text). |
| `answer` | optional | [Answer](#answer) | Experimental and never rendered: `{ value, unit, tolerance }`, `{ choice }` or `{ expr }`. Checked for shape only. |
| `hints` | optional | list of string | Experimental and never rendered: hints for the part. |
| `mistakes` | optional | list of string | Experimental and never rendered: common mistakes for the part. |
| `page_break` | optional | list of `write`, `compact`, `solution` or `key` | Start the part on a new page in these variants: write, compact, solution, key. |

More in the [guide](authoring.md#documents-problems-and-parts).

### Work field

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `lines` | choose one | whole number (at least 1) or `fill` | Writing lines: how many (a whole number of at least 1), or fill to reach the bottom margin. The pitch comes from the theme. |
| `box` | choose one | length or `fill` | An empty box: its height as a length such as 40mm or 4cm, or fill to reach the bottom margin. |
| `dots` | choose one | length or `fill` | A dotted area: its height as a length such as 40mm, at most 2000mm, rounded down to whole cells of the theme's grid (at least one), or fill to reach the bottom margin. |
| `squares` | choose one | length or `fill` | A squared area: its height as a length such as 40mm, at most 2000mm, rounded down to whole cells of the theme's grid (at least one), or fill to reach the bottom margin. |
| `graph` | choose one | length | A squared grid with two axes to plot on: its height as a length such as 80mm, at most 2000mm, rounded down to whole cells of the theme's grid (at least two). It is never split across pages and cannot be fill. |
| `x` | only with `graph` | string | The label at the arrow of the horizontal axis (inline text without a gap), such as `$t$` in s. |
| `y` | only with `graph` | string | The label at the arrow of the vertical axis (inline text without a gap), such as `$v$` in m/s. |
| `ruling` | only with `graph` | `squares` | The graph's ruling: squares, the default and only one so far. |
| `origin` | only with `graph` | `bottom-left` or `center` | Where the axes cross: bottom-left (the default), one cell in from the left and the bottom edge, or center. |
| `ticks` | only with `graph` | `true` or `false` | Whether both axes have a tick at every grid line, without numbers. Default false. |
| `canvas` | choose one | [Canvas](#canvas) | What students draw on, all of it printed for them: `{ plot, alt, width }` for a coordinate system with numbered axes, or `{ src, height, alt, source, license, styled }` for an image. The worked drawing is a figure in the part's solution. |
| `code` | choose one | whole number (1 to 200) | Numbered rows for handwritten code: how many, a whole number from 1 to 200. The pitch comes from the theme. |
| `language` | only with `code` | string | The programming language, such as python: kept for other tools, not printed. |
| `starter` | only with `code` | string | Code printed on the first rows as written, one line per row, also in the compact variant. Write it as a block scalar (starter: \|). |
| `table` | choose one | [Table to fill in](#table-to-fill-in) | A table to fill in: `{ head, rows, align, widths, transpose }`; head and rows are required. rows: 3 prints three empty rows; a list of rows gives some of the cells. It has no id, number or caption: use the label beside it. |
| `choices` | choose one | list (2 to 8) of [Choice](#choice) | Options to tick: 2 to 8 entries `{ text, correct }`, printed in this order. Exactly one is correct, or with multiple: true at least one. |
| `multiple` | only with `choices` | `true` or `false` | Whether several options may be correct. Default false. It is not printed: say in the prompt how many to tick. |
| `columns` | only with `choices` | whole number (1 to 4) | How many columns the options are printed in, from 1 (the default) to 4; they run down each column. |
| `truefalse` | choose one | list (at least 1) of [Statement](#statement) | Statements to mark as true or false: a list of entries `{ text, correct }`, printed in this order. |
| `matching` | choose one | list (3 to 8) of list (2) of string | Pairs to match: 3 to 8 entries [prompt, candidate], such as [Slope, `$m$`]. The prompts are numbered in this order; the candidates are lettered and printed in an order of their own. No two prompts and no two candidates may read the same. One pair: [prompt, candidate], two inline texts without a gap. In […], put a text with a comma, or a formula with braces or brackets, in single quotes: ['x = 0, y = 2', '`$\frac{1}{2}$`']. |
| `seed` | only with `matching` | whole number (at least 0) | Another order of the candidates, the same in every build: a whole number of at least 0. Default 0. |
| `label` | optional | string | A bold lead-in such as "Observation:", at the start of the first writing line or above the area. |

More in the [guide](authoring.md#writing-space-and-page-breaks).

### Canvas

Either `plot`, with an optional `width`, or `src` with its `height`. Only `write` prints a canvas, so the prompt has to make sense without it. It never splits across pages, and an image wider than its column at this `height`, or a plot whose `width` is a length wider than its column, fails the build.

Like [Figure](#figure) without `id` or `caption`, except for:

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `height` | required with `src` | length | The height of the image, as a length such as 70mm: the space to draw in. Required with src; the image keeps its proportions. |
| `width` | only with `plot` | number (above 0, at most 1) or length | The width of the coordinate system with its numbers: a fraction of the column above 0 up to 1, or a length such as 90mm. Default 0.6. Its cells are square, so this sets its height too. |
| `alt` | required | string | What is printed to draw on, for screen readers and the PDF's text layer. It is in the student sheet, so it must not state what to draw. |

More in the [guide](authoring.md#canvases-to-draw-on).

### Table to fill in

With a number for `rows`, `write` prints the head and all empty rows, `compact` the head and one empty row (with `transpose`, one empty column), `solution` only the head, or nothing if the part's `solution` has a `table` block, and `key` nothing. With a list of rows, `write` and `compact` print the given values and leave the gaps empty, `solution` prints the table with its answers, and `key` lists the answers under the part.

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `head` | required | list (at least 1) of string | The column heads, one per column (inline text each); with transpose, the label of each row. A column's head (inline text); with transpose, a row's label. A head holds no gap. |
| `rows` | required | whole number (1 to 20) or list (at least 1) of list (at least 1) of string (may be empty) | The rows: a whole number from 1 to 20 for that many empty rows (rows: 3; with transpose, empty columns), or a list of rows with one cell per head entry. A row may mix given values, written as strings ('1.0'), gaps to fill in, `{{answer}}`, and '', a cell that stays empty in every variant, for an observation without a fixed answer. |
| `align` | optional | list of `left`, `center`, `right` or `decimal` | Per head entry: left (the default), center, right, or decimal (the cells align on their first . or ,). With transpose it still refers to head entries, which are then rows. |
| `widths` | optional | list of number (above 0, at most 1) or `auto` | Per column: a share of the text column above 0 up to 1, or auto (as wide as its widest cell). The shares add up to at most 1. Without widths, the columns are equal and as wide as the text column together. Not with transpose. |
| `transpose` | default `false` | `true` or `false` | true prints each head entry as a row label with its values across, for a measurement series. Default false. |

More in the [guide](authoring.md#tables-to-fill-in).

### Choice

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `text` | required | string | The option as printed beside its box (inline text without a gap). |
| `correct` | default `false` | `true` or `false` | Whether the option is correct. Default false. |

More in the [guide](authoring.md#choices-and-truefalse-statements).

### Statement

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `text` | required | string | The statement to judge (inline text without a gap). |
| `correct` | required | `true` or `false` | Whether the statement is true: correct: true or false. |

More in the [guide](authoring.md#choices-and-truefalse-statements).

### Solution block

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `text` | choose one | string | A text block: paragraphs, lists and display math. Write it as a block scalar (text: \|). |
| `heading` | choose one | string | A sub-heading inside the problem (inline text). |
| `figure` | choose one | [Figure](#figure) without `id` | A figure in a solution: src and alt for an image file, with source and license, or plot and alt for a coordinate system drawn from numbers; optionally caption and width, and styled for a file, without an id. |
| `figures` | choose one | list (2 to 3) of [Figure in a row or side block](#figure-in-a-row-or-side-block) without `id` | Two or three figures side by side in a solution, without ids: a list of figures (src or plot, alt, …). |
| `table` | choose one | [Table](#table) without `id` | A table in a solution: `{ head, rows, caption, align, widths, transpose }`, without an id and without a number. |
| `note` | choose one | [Note](#note) without `id` | A note in a solution: `{ kind, title, text }`, without an id. |
| `code` | choose one | [Code listing](#code-listing) without `id` | Printed code in a solution: `{ language, body, caption, numbers }`, without an id. |

More in the [guide](authoring.md#documents-problems-and-parts).

### Answer

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `value` | choose one | string or number | A numeric answer, best quoted to keep its digits: "81e-6". |
| `choice` | choose one | string | The key of the correct choice, such as b. |
| `expr` | choose one | string | An expression such as "3/4*x". |
| `unit` | optional | string | The unit of value, such as m. |
| `tolerance` | optional | string or number | The accepted deviation of value, such as 3%. |

### Figure

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `src` | choose one | string | The image file, relative to the document folder with forward slashes: an .svg, .png or .jpg such as figures/pendulum.svg. |
| `styled` | only with `src` | `true` or `false` | Whether the figure takes the theme's colours and fonts (true, the default). false allows other colours; sentinel colours are still replaced. |
| `source` | only with `src` | string | Where the figure comes from (attribution). Required unless a script with the same name and .py lies beside src. |
| `license` | only with `src` | string | The figure's licence: an SPDX id such as CC-BY-4.0, or proprietary. Required unless a script with the same name and .py lies beside src. |
| `plot` | choose one | [Plot](#plot) | A coordinate system drawn from numbers, in place of an image file: `{ x, y, lines, points }`; x and y are `{ from, to, step, label }`. |
| `id` | optional | string | A stable key such as pendulum or part-b: lower case letters, digits and single hyphens, starting with a letter; unique in the document. main is reserved. |
| `alt` | required | string | What the figure shows, for screen readers and the PDF's text layer. It is printed into student sheets, so it must not state an answer. |
| `caption` | optional | string | The caption below the figure (inline text). |
| `width` | default `0.6` | number (above 0, at most 1) or length | The figure's width: a fraction of the column above 0 up to 1, or a length such as 60mm. Default 0.6. |

More in the [guide](figures.md).

### Plot

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `x` | required | [Horizontal axis](#horizontal-axis) | The horizontal axis: `{ from, to, step, label }`, such as `{ from: -4, to: 6, step: 1, label: $x$ }`. from and to are multiples of step, with at most 50 steps between them. |
| `y` | required | [Vertical axis](#vertical-axis) | The vertical axis: `{ from, to, step, label }`, such as `{ from: -4, to: 6, step: 1, label: $y$ }`. from and to are multiples of step, with at most 50 steps between them. |
| `lines` | default `[]` | list (at most 6) of [Plot line](#plot-line) | Up to six lines, each `{ slope, intercept }`, `{ through: [[x, y], [x, y]] }` or `{ connect: [[x, y], …] }`, optionally with a label. The theme gives each its colour and dashes, in this order. |
| `points` | default `[]` | list (at most 50) of [Plot point](#plot-point) | Up to 50 marked points, each `{ at: [x, y], label }`; the label is optional. |

More in the [guide](plots.md).

### Horizontal axis

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `from` | required | number (-1000000 to 1000000) | The value at the axis's first grid line: a multiple of step, such as -4. |
| `to` | required | number (-1000000 to 1000000) | The value at the axis's last grid line: a multiple of step above from, such as 6. |
| `step` | required | number (above 0, at most 1000000) | The distance between two grid lines, in the axis's unit: a number above 0 with at most three decimals, such as 1 or 0.5. A cell of the grid is always square, one step wide and one step high. |
| `label` | optional | string | What the horizontal axis shows, such as `$x$` or `$t$` in s (inline text without a gap). |

More in the [guide](plots.md#axes).

### Vertical axis

Like [Horizontal axis](#horizontal-axis), except for:

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `label` | optional | string | What the vertical axis shows, such as `$y$` or `$v$` in m/s (inline text without a gap). |

More in the [guide](plots.md#axes).

### Plot line

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `slope` | choose one | number (-1000000 to 1000000) | The slope of a straight line, a number such as 0.5; with intercept. Write a slope such as 1/3 as through: two points of the line. |
| `intercept` | required with `slope` | number (-1000000 to 1000000) | Where the line crosses the vertical axis, the value at x = 0, such as -1. Required with slope. |
| `through` | choose one | list (2) of list (2) of number (-1000000 to 1000000) | Two different points of a straight line, [[x, y], [x, y]]. It is drawn from edge to edge of the plot; a vertical line has two points with the same x. A point [x, y] in the units of the axes. Numbers take a decimal point in every language: [2.5, -1], not [2,5, -1]. |
| `connect` | choose one | list (2 to 50) of list (2) of number (-1000000 to 1000000) | Two to 50 points joined in this order, such as measured values: [[0, 1.2], [1, 1.9], [2, 3.1]]. It ends at its first and last point; every point lies in the plot. A point [x, y] in the units of the axes. Numbers take a decimal point in every language: [2.5, -1], not [2,5, -1]. |
| `label` | optional | string | The line's name, such as `$g$`, printed beside it (inline text without a gap). |

More in the [guide](plots.md#lines).

### Plot point

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `at` | required | list (2) of number (-1000000 to 1000000) | A point [x, y] in the units of the axes. Numbers take a decimal point in every language: [2.5, -1], not [2,5, -1]. |
| `label` | optional | string | The point's name, such as N or `$S$`, printed beside it (inline text without a gap). |

More in the [guide](plots.md#points).

### Figure in a row or side block

Like [Figure](#figure), except for:

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `width` | default `1` | number (above 0, at most 1) or length | The figure's width: a fraction of its own column in the row or side block above 0 up to 1, or a length such as 60mm. Default 1, the whole column. |

More in the [guide](figures.md#rows-and-side-blocks).

### Side block

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `figure` | required | [Figure in a row or side block](#figure-in-a-row-or-side-block) | The figure, in its own column: a figure (src or plot, alt, caption, …), numbered with the other figures. |
| `items` | required | list (at least 1) of [Side item](#side-item) | What stands beside the figure: text, heading and part items in reading order. |
| `ratio` | default `0.35` | number (0.2 to 0.8) | The figure column's share of the text width, from 0.2 to 0.8. Default 0.35. |
| `position` | default `right` | `left` or `right` | Where the figure stands: right (the default) or left of the items. |

More in the [guide](figures.md#rows-and-side-blocks).

### Side item

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `text` | choose one | string | A text block: paragraphs, lists and display math. Write it as a block scalar (text: \|). |
| `heading` | choose one | string | A sub-heading inside the problem (inline text). |
| `part` | choose one | [Part](#part) without `page_break` | A part (a, b, c) beside the figure of a side block: id and prompt, optionally work, solution and result. A side block is printed on one page, so its parts take no page_break and no field of size fill. |

### Table

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `id` | optional | string | A stable key such as pendulum or part-b: lower case letters, digits and single hyphens, starting with a letter; unique in the document. main is reserved. |
| `head` | required | list (at least 1) of string | The column heads, one per column (inline text each); with transpose, the label of each row. A column's head (inline text); with transpose, a row's label. A head holds no gap. |
| `rows` | required | list (at least 1) of list (at least 1) of string (may be empty) | The rows: lists of cells, each as long as head. With transpose, each row is printed as a column. One row: a cell per head entry, in the head's order. A cell: inline text, written as a string ('1.0', not 1.0, which loses its zero). For a cell without a value write a gap, `{{answer}}`, to be filled in, with the answer in the solution and the key; two quotes, '', for a cell that stays empty in every variant; or a dash, '–', for a value that was not measured. |
| `caption` | optional | string | The caption, printed after "Table n" above the table (inline text). |
| `align` | optional | list of `left`, `center`, `right` or `decimal` | Per head entry: left (the default), center, right, or decimal (the cells align on their first . or ,). With transpose it still refers to head entries, which are then rows. |
| `widths` | optional | list of number (above 0, at most 1) or `auto` | Per column: a share of the text column above 0 up to 1, or auto (as wide as its widest cell, the default). The shares add up to at most 1. Not with transpose. |
| `transpose` | default `false` | `true` or `false` | true prints each head entry as a row label with its values across, for a measurement series. Default false. |

More in the [guide](authoring.md#tables-and-notes).

### Note

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `id` | optional | string | A stable key such as pendulum or part-b: lower case letters, digits and single hyphens, starting with a letter; unique in the document. main is reserved. |
| `kind` | required | `definition`, `rule`, `formula`, `example` or `warning` | What the note holds, printed as its label: definition, rule, formula, example or warning. |
| `title` | optional | string | A title after the kind's label (inline text). |
| `text` | required | string | The note's content: paragraphs, lists and display math. Write it as a block scalar (text: \|). |

More in the [guide](authoring.md#tables-and-notes).

### Word bank

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `words` | required | list (at least 2) of string | The entries, at least two: words, phrases or formulas (inline text, no gaps). Students see all of them, in an order that follows from the entries alone. |

More in the [guide](authoring.md#word-bank).

### Code listing

| Field | Use | Value | Meaning |
| --- | --- | --- | --- |
| `id` | optional | string | A stable key such as pendulum or part-b: lower case letters, digits and single hyphens, starting with a letter; unique in the document. main is reserved. |
| `language` | optional | string | The programming language, such as python: kept for other tools, not printed. |
| `numbers` | default `false` | `true` or `false` | true prints a number before each line, from 1. Default false. |
| `body` | required | string | The code, printed as written with its indentation and blank lines: 1 to 40 lines, never wrapped. Write it as a block scalar (body: \|). It cannot hold gaps. |
| `caption` | optional | string | The caption above the code (inline text). |

More in the [guide](authoring.md#code-listings).
