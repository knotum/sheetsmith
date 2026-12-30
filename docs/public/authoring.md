# Authoring worksheets

Start with the [first worksheet](index.md). For a larger
synthetic example, read [example-1](../../fixtures/content/documents/physics/example-1/document.yaml)
or its [German counterpart](../../fixtures/content/documents/physics/example-1-de/document.yaml).
To look up a key, its values and its default, use the [field reference](fields.md).

## Content root and config

Keep one document at `documents/<subject>/<slug>/document.yaml` and a
`sheetsmith.config.yaml` at the content root. The folder name is the slug used by
`check` and `build`. YAML elsewhere under `documents/`, or a document folder
without exactly `document.yaml`, is an error. The document's `subject` must match
its subject folder and a config subject key.

[`sheetsmith new`](commands.md#create-a-worksheet) creates both files. See the
[minimal config](index.md#what-new-created) for a working example.

`tool` must match the installed Sheetsmith version. Optional defaults include
`theme`, `lang`, `paper`, `license`, `header_fields`, `suffixes` and `publish`.
The default theme is `default` ([make your own](themes.md)), language is `en`, and paper is `a4`.
`publish` is reserved for the publishing workflow; it does not limit `build`.
`header_fields` sets the fill-in line on page 1 of `write` and `compact`: a list of
`name`, `date` and `class`, printed in the order you write. `header_fields: []` hides
the line. A document's list replaces the config's; without either, the theme decides.
See the [config fields](fields.md#config) for all keys and defaults, and for those a
document can override.
Unknown keys are errors, including in nested objects.

## Documents, problems and parts

Every document needs `schema: 1`, `kind: worksheet`, `title`, `subject`, `level`,
`topic`, and either `problems` or `items`. Use `level: { from: 9 }`, a range such as
`{ from: 9, to: 10 }`, or `uni`. The [document fields](fields.md#document) list the
optional metadata and defaults. Set `eyebrow: Practice · Year six` for the line above
the title, or `source: Practice collection` for the [footer](themes.md#footer).
Both are plain text visible to students. A theme can [change the heading](themes.md#header-and-title).

Use `problems` for numbered problems. Each has an `id` and `items`, with optional
`title`, `source`, `columns` and `given`. Use top-level `items` for a single problem without
a problem header. Items appear in order; each has one block key: `text`, `heading`,
`break`, `part`, `figure`, `figures`, `side`, `table`, `note`, `wordbank` or `code`.

Everything before the first `part` uses the full width of its column. For example, a rule
box lines up with the problem title and a smaller figure is centred between the margins.
This starts again with each problem. A part [beside a figure](figures.md#rows-and-side-blocks)
counts too. The theme sets the [alignment after a part](themes.md#writing-space).

A short `source` is printed at the right of the problem's title. One that would leave the
title too little room goes below it. If a word in the title or source is still too wide,
`build` reports `layout/oversize` at that field. Shorten the word or add a hyphen where
it may break. A title or source taller than a page continues on the next
one, or fails as `layout/oversize` when a part follows it. Shorten it in both cases.

In the default theme, `authors` share the left part of the [footer](themes.md#footer) with the licence.
A longer list can take a second line and move the revision stamp to the right. Check the key too.
Its variant name takes up space that the student copies leave free. If the footer fails with
`layout/oversize`, shorten the names or increase the theme's bottom margin.

A part has `id` and `prompt`, and may have `marks`, `work`, `solution` and `result`.
Each part needs a solution unless it owns a gap or has [boxes to tick](#choices-and-truefalse-statements)
or [pairs to match](#matching). A solution is text or a list of
`text`, `heading`, `figure`, `figures`, `table`, `note` and `code` blocks. Solution blocks
have no ids or numbers. `result` is a short final answer, highlighted in the solution
and listed in the key. `answer`, `hints` and `mistakes` are experimental and never
printed. See [output variants](commands.md#variants).

`lead` introduces the document. Document and problem `given` values are lists of
`{ label, value }`. Both label and value use inline text.

To show how much a part is worth, add a positive whole number such as `marks: 2`.
It prints as “2 marks” in English or “2 BE” in German, at the right of the prompt.
A long prompt wraps before the marks. The writing space keeps its width.

### Parts in columns

For two short calculations side by side, set `columns: 2` on a numbered problem.
In this fragment of `document.yaml`, a) and b) share a row. Part c) uses the whole width.

```yaml
problems:
  - id: sums
    columns: 2
    items:
      - part:
          id: first
          prompt: Add 9 and 6.
          marks: 1
          work: { dots: 20mm }
          solution: Start at 9 and count on six.
          result: '15'
      - part:
          id: second
          prompt: Add 8 and 7.
          marks: 1
          work: { dots: 20mm }
          solution: Start at 8 and count on seven.
          result: '15'
      - part:
          id: compare
          span: full
          prompt: Explain why the two sums agree.
          marks: 2
          work: { lines: 2 }
          solution: Moving one from the first number to the second keeps the total.
          result: One addend loses what the other gains.
```

`write` and `compact` pair consecutive parts from left to right. A new row starts
after a text, figure or other block and when a part starts a new page. One part
left over stays on the left. A part with `span: full` or `fill` always gets the full
width. `solution` and `key` keep one column.

A row stays on one page, with the first writing areas level below both prompts and any labels.
If it is too tall or something is too wide, `build` reports `layout/oversize`.
Use `span: full` on the longer part or shorten the exercise.
The [theme](themes.md#writing-space) sets the gap between columns and the left edge of the writing space.

## Editor completion

For field names and descriptions as you type, point a YAML editor that understands
`yaml-language-server` comments to the [document schema](../../schema/document.v1.json).
Sheetsmith brings this file along. In your worksheet folder, copy it and the one for the config into a new
folder `schema`. There they stay with your worksheets, also on another computer.
Replace `0.1.0` below with the value of `tool` in your `sheetsmith.config.yaml`. The
[default version](commands.md#check-the-tool-version) may be newer.

```sh
mkdir schema
version=0.1.0
cp ~/.local/share/sheetsmith/"$version"/schema/config.v1.json schema/
cp ~/.local/share/sheetsmith/"$version"/schema/document.v1.json schema/
```

If `cp` does not find the files, look for the line `Program:` in the output of the
[installation](install.md#what-the-command-does). It names the folder that holds `schema`.

Add the matching comment as the first line of each file, replacing any old schema comment.
The path starts at the file you are editing.

| File in your worksheet folder | First line |
| --- | --- |
| `sheetsmith.config.yaml` | `# yaml-language-server: $schema=./schema/config.v1.json` |
| `documents/<subject>/<slug>/document.yaml` | `# yaml-language-server: $schema=../../../schema/document.v1.json` |

After you [upgrade the project](commands.md#upgrade-a-project), set `version` to the new value of
`tool` and run the two `cp` lines again. Run
[`check`](commands.md#check-content) even when the editor finds no errors. It also checks
rules between fields, references and formulas.

## Writing space and page breaks

| Field | Prints |
| --- | --- |
| `{ lines: 4 }` | Writing lines |
| `{ box: 40mm }` | An empty box |
| `{ squares: 40mm }`, `{ dots: 40mm }` | A squared or dotted area |
| `{ graph: 80mm }` | A grid with two axes to plot on |
| `canvas` | [Numbered axes or an image to draw on](#canvases-to-draw-on) |
| `{ code: 6 }` | Numbered rows for handwritten code |
| `{ table: { head: [Time, Distance], rows: 3 } }` | [A table to fill in](#tables-to-fill-in) |
| `choices`, `truefalse` | [Boxes to tick](#choices-and-truefalse-statements) |
| `matching` | [Pairs to match by letter](#matching) |

The [work field reference](fields.md#work-field) shows which option belongs to which
field. Every field can have a `label`. Use a list for multiple fields and `mm` or `cm` for lengths.
Labels are bold, above the area or on the first writing line. A label wider than half
the column moves above the lines. Only `write` prints the writing space.
Boxes to tick, pairs to match and tables also appear in `compact` and `solution`.

A label of writing space with a gap is a question, such as `label: '0.5 H in mH: {{500}}'`. `compact` prints
it with a blank and `solution` with the answer, both without the writing space. Other labels, such as
“Calculation:”, stay in `write` only. In `solution`, the worked solution follows the first writing space's
label, and later labels with a gap come after it. Put instructions such as “Explain why” in the
`prompt` so students see them on both copies.

Squares, dots and graphs consist of whole cells of the theme's grid (5 mm by default),
so a height is rounded down: `dots: 62mm` gives 12 rows. The limit is `2000mm`.
Outside [paired parts](#parts-in-columns), areas and rows taller than 120 mm can
break across pages. A graph or canvas never breaks.

A graph takes these options:

```yaml
work: { graph: 80mm, x: $t$ in s, y: $v$ in m/s, origin: center, ticks: true }
```

`origin` is `bottom-left` (the default, one cell in from the edges) or `center`. `ticks`
marks every grid line on both axes, without numbers. `x` and `y` are inline text at the
arrows, without gaps (`lint/gap-in-axis-label`), on one line each. The
[theme](themes.md#coordinate-systems) chooses lines or dots. Use `ruling: squares`
to require grid lines in every theme.

A code field can start with printed code, one line per row:

```yaml
work:
  code: 6
  language: python
  starter: |
    def y(x):
```

For several lines, use `starter: |` and indent the code as shown. With `starter: >`,
YAML can join two statements on one line. `check` reports `text/folded-scalar`
at the second non-empty line. A single line can use any YAML string style.

`compact` prints the starter too, as plain lines. `solution` and `key` leave it out, so
repeat in the solution any code its reader needs. The starter may not have more lines than the
field has rows (`schema/starter-too-long`). Lines are never wrapped: one that is too wide
fails the build with `layout/oversize`. `language` is stored but not printed. `code` can
have up to 200 rows.

A starter cannot contain `{{`, even where the language uses it, as in a nested Java array
or an escaped brace in a Python f-string. It fails with `lint/gap-in-string`, because a
gap written there by mistake would print its answer. There is no escape: `\{{` fails too.
Choose code without double braces, or leave that line for the students to write.

`break: [write, solution]` starts a new page in the named variants; `break: []`
applies to all variants. A part can use `page_break` with a list of variants, except
inside a side block. Breaks also apply to the key, even when a part has no key entry.
The line between two problems is left out where the first ends with a `break` in that
variant, so it does not open the new page.

`lines`, `box`, `dots` and `squares` take `fill` instead of a size:

```yaml
work: { dots: fill }
```

In `write`, such a field takes the rest of the page and ends it: what follows starts on
a new page. It is at least 40 mm tall, rounded up to whole lines or cells. With less room
the whole part moves to the next page. Only a part too long for one page, counted with the
headings and given values before it, breaks between its fields instead, and the `fill`
field moves alone. Only the last field of a part can be `fill`, and none in a side block
(`schema/misplaced-fill`).

For code that students only read, use a [code listing](#code-listings).

`max_pages: { write: 2, compact: 1 }` sets the most pages a variant may have, each a
whole number of at least 1. Leave out the variants without a limit. `check` only
validates the numbers; `build` compares them with the laid-out pages. See
[page budgets and the page report](commands.md#page-budgets-and-the-page-report).

## Canvases to draw on

A `canvas` puts numbered axes or an image right under the prompt. Students draw on it, and
the worked drawing goes into the `solution`:

```yaml
- part:
    id: draw
    prompt: |
      Draw the graph of $y = x - 1$ for $x$ from $-2$ to $4$.
    work:
      canvas:
        plot:
          x: { from: -2, to: 4, step: 1, label: $x$ }
          y: { from: -3, to: 3, step: 1, label: $y$ }
        alt: An empty coordinate system, x from minus 2 to 4 and y from minus 3 to 3.
        width: 80mm
    solution:
      - figure:
          plot:
            x: { from: -2, to: 4, step: 1, label: $x$ }
            y: { from: -3, to: 3, step: 1, label: $y$ }
            lines:
              - { slope: 1, intercept: -1 }
          alt: A straight line through 0, minus 1 and 1, 0.
          width: 80mm
```

`plot` works as in a [figure](plots.md), including [function curves](plots.md#functions).
Copy it into the solution and add the answer there. If you change the axes,
change both. `width` is a share of the column or a length.
The [theme](themes.md#coordinate-systems) sets the default (normally 0.6) and
can place numbers at the axes to leave the full width for the grid.
Cells are square, so the width also sets the height. A length wider than the column,
for example in a [side block](figures.md#rows-and-side-blocks), fails with `layout/oversize`:
write a smaller one, or `width: 1` for the whole column.

For a schematic or a diagram, use an image. It needs a `height`, and `source` and `license`
as any [image file](figures.md) does:

```yaml
work:
  canvas:
    src: figures/lens.svg
    height: 50mm
    alt: A lens on its axis with an arrow as the object. No rays are drawn.
    source: Synthetic illustration
    license: MIT
  label: 'Construction:'
```

An image that would be wider than the column at this height fails with `layout/oversize`,
which names a height that fits, or tells you to crop a very long image. `styled` and the removal of
[private data from photos](figures.md#photos-and-private-data) work as for figures.

**Students get the drawing and its alt text.** A function prints as a curve,
with any label you give it. Include a line only when it is part of the task,
such as one to mirror. Keep the answer in `solution`. For an image, use one
file without the answer and one with it.

Only `write` prints a canvas. In `compact`, students draw on their own paper, so say in the
prompt what to draw and which range the axes have. The solution prints your worked drawing in
its place. Choose by what the student needs:

| You want | Use |
| --- | --- |
| Numbered axes, or a picture to draw on | `canvas` |
| A grid where students choose the scale | `graph` |
| A picture to read, also in `compact` and the solution | a `figure` item before the part |

A canvas has no `id`, number or caption, so `[@…]` cannot refer to it; use `label` to name it.
Labels inside the plot hold no gap (`lint/gap-in-plot`). See
[drawing](../../fixtures/content/documents/physics/drawing/document.yaml) for a complete sheet.

## Choices and true/false statements

Both are fields of `work`. Mark the correct entries, and the student copies show empty
boxes, the solution crosses the right ones and the key lists them:

```yaml
- part:
    id: slope
    prompt: |
      Which line falls? Tick **exactly one**, and give a reason.
    work:
      - choices:
          - text: $y = 2x - 3$
          - text: $y = -2x + 3$
            correct: true
          - text: $y = 3$
        columns: 3
      - { lines: 2, label: 'Reason:' }
    solution: |
      Its slope $-2$ is negative.
- part:
    id: lines
    prompt: |
      True or false?
    work:
      truefalse:
        - { text: Every straight line has a slope., correct: false }
        - { text: Parallel lines have the same slope., correct: true }
```

`choices` takes 2 to 8 options. Exactly one is `correct: true`; with `multiple: true` one
or more are. Nothing on the sheet shows which of the two applies, so say in the prompt how
many boxes to tick. `columns` (1 to 4) prints short options side by side; they run down
each column, and the first columns hold one more when they do not divide evenly.
`truefalse` takes one or more statements, and each needs `correct`.

Options are printed in the order you write them, so vary the place of the correct one.
Texts are inline text. Neither they nor the `label` can hold a gap (`lint/gap-in-choice`).

Such a part needs no `solution`. If you write one, it is printed where the first other
field was, as the lines for the reason above, or after all options and statements when
there is no other field.

A field never splits across pages, and the first one stays with the prompt; split a long
list of statements into two fields. A word
or formula wider than its option or statement fails with `layout/oversize`: shorten it, or
give a long word a hyphen to break at. For options side by side, fewer `columns` help too.
See [quick-check](../../fixtures/content/documents/maths/quick-check/document.yaml) for a
complete sheet.

## Matching

Write each prompt together with the candidate that belongs to it:

```yaml
- part:
    id: symbols
    prompt: |
      Which symbol belongs to which term? Write the letter in the box.
    work:
      matching:
        - [Slope, $m$]
        - ['Intercept, on the $y$-axis', $b$]
        - [Zero, $x_0$]
```

Students get the prompts numbered in your order, each with a box for a letter, and the
candidates lettered in another order. The solution fills in the letters and the key lists
them, here “1: A, 2: C, 3: B”. The part needs no `solution`; one you write is placed as
[beside choices](#choices-and-truefalse-statements).

`matching` takes 3 to 8 pairs of inline text. In `[…]`, quote a text with a comma, as above,
or it counts as two (`schema/wrong-type`). Quote a formula with braces or brackets as well, or
the file cannot be read (`yaml/syntax`): `[Frequency, '$\frac{1}{T}$']`. Use single quotes, as
double quotes change the backslash. Quote numbers too: `'2'`. Neither the texts nor the `label`
can hold a gap (`lint/gap-in-matching`).

The order of the candidates follows from their texts alone, never from your pairs, and stays
the same in every build. For another one, such as for a second group, add a `seed`, a whole
number that is 0 by default:

```yaml
work:
  matching: [[Slope, $m$], [Intercept, $b$], [Zero, $x_0$]]
  seed: 2
```

Before you print, build with `--png` and check in the solution:

- **Is each letter the only right one?** Two prompts or two candidates that read the same fail
  with `lint/duplicate-match`. Equal values written differently, such as `$0.5$` and
  `$\frac{1}{2}$`, a number once as text and once as a formula (`'2'` and `$2$`), which look
  alike in print, or a candidate that also fits another prompt are yours to find.
- **Do the texts give the answer away?** A shared word, unit or grammatical form can.
- **Is the order usable?** By chance, a prompt may stand beside its own candidate. Leave single
  ones: if you always avoid them, students can rule them out. Take another `seed` only if all
  letters come out as A, B, C and so on.

A field never splits across pages. The prompts and the candidates each have half of the
width, so a long word or formula can fail with `layout/oversize`, above all in a side block.
The error names a candidate by its printed letter and points at its text in your pairs.
See [match](../../fixtures/content/documents/maths/match/document.yaml) for a complete sheet.

## Word bank

A `wordbank` is a box of words that students choose from. It is an item of its own, before the
parts that use it:

```yaml
- text: |
    Complete the sentences with words from the box. Two words are left over.
- wordbank:
    words: [amplitude, frequency, period, spring]
- part:
    id: time
    prompt: |
      The time of one full swing is the {{period}}.
- part:
    id: count
    prompt: |
      The number of swings per second is the {{frequency}}.
```

**Everything in the box is printed for students.** List every entry yourself, the answers and a few
words that fit no gap. Nothing is taken from the gaps, so there is no `auto` and no `extra`
(`schema/unknown-key`). `compact` and `solution` print the same box, `key` leaves it out.

`words` takes at least two entries of inline text, without gaps (`lint/gap-in-wordbank`). In `[…]`,
quote an entry with a comma, braces or brackets, and always quote numbers and words such as
`'true'` and `'null'`.

The entries are printed in another order than yours. It follows from the entries alone and stays the
same in every build, so you can list the answers first. You cannot choose it.

Before you print, build with `--png` and check:

- **Is every answer in the box**, spelled as in its gap? No error tells you about a missing one.
- **Does only one entry fit each gap?** A capital letter or an ending can also give an answer away.
- **How often may a word be used?** Say so in the text above, or list a word twice if it is needed twice.

The box never splits across pages, and a short one stays with the exercise after it. A box taller than
a page, or a word wider than the box, fails with `layout/oversize`. It cannot stand in a side block or
a solution. See [tenses](../../fixtures/content/documents/english/tenses/document.yaml) for a complete
German sheet.

## Code listings

A `code` item prints a program, or its output, for students to read. For rows to write code in, use
the [work field](#writing-space-and-page-breaks) `code`. A task often needs both, and the changed
program as a listing in the solution:

```yaml
- code:
    language: python
    caption: Counting laps
    numbers: true
    body: |
      laps = 0
      for day in range(1, 5):
          laps = laps + 2 * day
      print(laps)
- part:
    id: change
    prompt: |
      Change line 2 so that the program counts six days.
    work:
      code: 4
      starter: |
        laps = 0
    solution:
      - code:
          caption: The changed program
          body: |
            laps = 0
            for day in range(1, 7):
                laps = laps + 2 * day
            print(laps)
```

**A listing between the parts is printed for students**, in `write` and `compact`, and again in
`solution`. One in a `solution` is printed there only. `key` prints neither, so add a `result` for
an entry in the key.

- Write `body: |` and the code below it, indented. Indentation and blank lines are printed as written;
  blank lines at the end are dropped. Other forms can join lines (`text/folded-scalar`). If the
  first line of the code is itself indented, write `body: |2` and start every line
  two spaces further in than `body`: YAML removes these two and keeps the rest.
- `numbers: true` numbers the lines from 1. Use it when a task says “line 3”.
- If indentation matters, describe it in a sentence beside the listing, as in the
  [loop exercise](../../fixtures/content/documents/computing/schleifen/document.yaml).
  Text extracted from a PDF can lose the indentation. Check the printed lines too.
- `caption` is inline text above the code.
- `language` is stored but not printed, and nothing is highlighted.
- Sheetsmith does not run or check the code. Run it yourself, and compare the output you print.

A listing has 1 to 40 lines (`schema/listing-too-long`) and never splits across pages. Lines are
never wrapped, as a line break can change what code means. With the default theme, about 70
characters fit, fewer beside a figure. A longer line fails the build with `layout/oversize`, which
names the line and how many characters fit.

`body` cannot contain `{{`, `\gap{` or `\gap[`, in a solution either (`lint/gap-in-string`). A gap
written there by habit would print its answer to students. The price is that some valid code needs
another form. Write a nested Java array as `{ {1, 2}, {3, 4} }`, with spaces between the braces. An
f-string with escaped braces cannot be printed, so choose another example. To let students complete
code, leave the line out and ask for it in a code field.

An `id` is allowed but `[@id]` cannot refer to a listing: name it by its caption. A listing cannot
stand in a side block, only in the solution of a part there. See
[schleifen](../../fixtures/content/documents/computing/schleifen/document.yaml) for a complete
German sheet.

## Tables to fill in

To put a table right under a prompt, write it as a field of the part's `work`. A `table`
[item](#tables-and-notes) between two parts is for information to read: it is printed after
the solution of the part before it, and its gaps are listed there in the key.

For a value table, give the known cells and write the others as gaps:

```yaml
- part:
    id: values
    prompt: |
      Complete the value table of $y = 2x + 1$.
    work:
      table:
        head: [$x$, $y$]
        align: [center, center]
        transpose: true
        rows:
          - ['0', '1']
          - ['1', '{{3}}']
          - ['2', '{{5}}']
```

A gap that fills its cell prints as an empty cell. A `\gap` in a formula draws its own box
there, so prefer `{{…}}` unless the answer needs a formula.

The solution shows this table with its answers and the key lists them under the part, so it
needs no `solution`. If you write one, do not repeat the table there.

The key names each answer by its printed row and column, here “$y$: 1 → 3; 2 → 5”. The names
are the first row and the first column as printed, with or without `transpose`, so there is
nothing to add. Each printed row with gaps gets its own line. If the gaps of several rows are
all in one column, they share one line that also names the top left cell: “Speed in m/s →
Distance in m: 0.8 → 8; 2.0 → 20”.

Give every row and column its own label of text or a formula. The key lists all answers of
the table without names, in printed order, if one of these holds outside the top left cell:

- a label is empty, holds a gap, repeats, or contains other markup, `;` or `→`, or
- a gap shares its cell with text, or is a `\gap` in a formula.

For measurements, `rows` is the number of empty rows, from 1 to 20:

```yaml
- part:
    id: walk
    prompt: |
      Walk at a steady speed and measure three times.
    work:
      table: { head: [Time in s, Distance in m], rows: 3 }
      label: 'My readings:'
    solution: |
      The readings differ. Twice the time gives about twice the distance.
```

`compact` prints one empty row as a model for the student's notebook. Say how many readings to take
in the prompt. Choose `write` for students who will record all readings on the sheet itself.

The solution prints only the head, or nothing of this table
if your `solution` has a `table` block, for example with typical readings. The key lists
nothing. Such a part still needs a `solution` (`lint/missing-solution`): say what to expect.
For an entry in the key, add a `result` too, such as the expected readings.
[`check --require-key`](commands.md#require-a-complete-answer-key) reports every part without an entry.

What a cell holds decides who sees it:

| Cell | Student copies | Solution | Key |
| --- | --- | --- | --- |
| `'1.5'` | 1.5 | 1.5 | – |
| `'{{1.5}}'` | empty | 1.5, highlighted | 1.5, with its row and column |
| `''` | empty | empty | – |

Use `''`, with the quotes, for an observation without a fixed answer. It works in every table
but not in a `head`. A cell with nothing at all is an error (`schema/wrong-type`), and so is
one with only spaces (`text/empty`), so that you notice a forgotten value.

`head`, `rows`, `align`, `widths` and `transpose` work as in [any table](#tables-and-notes).
The table is as wide as the text and its columns are equal; `widths` gives a column for
remarks more room. With `transpose`, `rows: 3` gives three empty columns, and there is room
for about eight. There is no `id`, number or `caption`; use `label`, which holds no gap
(`lint/gap-in-table-label`).

For a column of headers on the left, write `transpose: true`. Each list in `rows`
then makes one column of values. Here the two trials stand side by side, with
space for a calculation below the table.

```yaml
- part:
    id: difference
    prompt: How much longer did trial B take?
    work:
      - table:
          head: [Trial, Time in seconds]
          transpose: true
          rows: [[A, '7'], [B, '12']]
      - lines: 2
    solution: Subtract 7 seconds from 12 seconds.
    result: 5 seconds
```

The [theme](themes.md#tables-to-fill-in) sets the width of the left header and
can remove the outer frame. It centres cells with inner lines only, unless you
set `align`. With either style the left header stays left-aligned.

The table never splits across pages, and as the first field it stays with the prompt. Split a
long one into two fields. See [walk](../../fixtures/content/documents/physics/walk/document.yaml)
for a complete sheet.

## Tables and notes

A `table` needs `head` and `rows`. Each row has one cell per header entry.
Cells are inline text: quote numeric strings such as `'1.0'`, and use
`–` for a missing reading or `''` for a cell that [stays empty](#tables-to-fill-in).
In a list in `[…]`, also quote text with a comma, such as `'1,5'` or `'$10\,T$ in s'`.
A mismatched row produces `schema/column-count`.

| Optional key | Meaning |
| --- | --- |
| `id` | Makes the table a numbered reference target |
| `caption` | Inline text above the table |
| `align` | Per-column `left` (default), `center`, `right` or `decimal` |
| `widths` | Per-column shares of the text width or `auto` |
| `transpose` | Turns each header and its values into a row |

Numeric widths must total at most 1; `auto` needs some width left over.
`transpose: true` cannot be combined with `widths` (`schema/widths-and-transpose`).
Decimal alignment uses the first `.` or `,`. Numbers in decimal columns do not
wrap, so leave enough room. A transposed table has a column per original row;
split long series into smaller tables.

A table up to a quarter of the page's text area high stays on one page with its caption. This can
leave blank space on the page before. A taller table splits between rows, and a normal one repeats
its header on each page.

A cell such as `'{{2.0 s}}'` becomes blank in student PDFs. Headers cannot contain
gaps (`lint/gap-in-table-head`), because they repeat across pages.

A `note` needs `kind` and `text`, with optional `title` and `id`. Its kind is
`definition`, `rule`, `formula`, `example` or `warning`, printed as a locale label.
Solutions can contain tables and notes, but without ids.

### Words wider than their column

Lines break between words, after a hyphen, and in a formula after an operator or a
relation such as `+` or `=`. The default theme does not hyphenate words. A long
word in a narrow column therefore fails the build with `layout/oversize` at its
cell, instead of running into the next column:

```yaml
- table:
    head: [Schwingungsdauer, Fadenlänge]
    widths: [0.2, 0.8]
    rows:
      - ['2,0 s', '1,0 m']
```

The error gives the width of the word and of its room, which is the column's width
less a margin of 3 mm (the theme's `space.paragraph`) on either side. Give the
column more of the width (here `widths: [0.3, 0.7]`), use a shorter word, or write
a hyphen where it may break (`Schwingungs-Dauer`). Fractions and inline code
without spaces do not break either. In a transposed table each header entry
reports its values once, at the first that does not fit. The same check covers
text and captions in a [side block](figures.md#rows-and-side-blocks), where
`ratio` sets the widths, the captions of figure rows and [code listings](#code-listings), and text
across the whole page.

A display formula (`$$ … $$`) never breaks by itself. Split a long one with
`\begin{aligned} … \\ … \end{aligned}`. [Commands](commands.md#layout-errors-and-limits) lists what is
not checked.

## References

Write `[@id]` to refer to a problem, part, figure or table, including a later one.
Ids must be unique across the document; `main` is reserved. Notes and code listings are
not reference targets. Invalid references produce `lint/unknown-reference`.

Problems count from 1, parts from a within each problem, and figures and tables
each from 1 across the document. Labels are stable across variants: for example,
“Problem 1”, “1 b)”, “Figure 2” or “Table 1”, with locale-specific words and
nonbreaking spaces. In an `items` document a part reference is just “b)”.
Solution figures and tables are unnumbered. Figure rows count left to right.

Next: [text and math](text-math.md), [figures](figures.md), or
[checking and building](commands.md).
