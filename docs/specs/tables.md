# Spec: tables to fill in

> Status: experimental, lab branch only, 2026-12-24. It adds to the [core spec](core.md) and the
> [lab amendment](lab.md); where it is silent, they apply. It settles core's [open question](core.md#open-questions)
> about empty cells and the open table of its [work fields](core.md#work-fields).

A trial tutor wanted a value table under a prompt. A `table` item stands after the part, so it was printed after the
worked solution, and a gap in one that stands before its part is listed under the part before it. Measurements had no
form at all: a cell needed a fixed answer. How to write both is in the [user guide](../user/authoring.md#tables-to-fill-in).

## Contract

```yaml
work: { table: { head: [Time in s, Distance in m], rows: 3 } } # an open table: three rows to write in
```

```yaml
work:
  table: # a given table: values, gaps and cells without a fixed answer
    head: [$x$, $y$, Remark]
    rows:
      - ['0', '1', '']
      - ['2', '{{5}}', '']
```

- [x] `head`, `rows`, `align`, `widths` and `transpose` are those of the [table block](core.md#blocks), with its rules and
  errors. `rows` may also be a whole number from 1 to 20. A work table has no `id`, number or `caption`; it takes the
  `label` of every work field.
- [x] `''` is an empty cell in the body of any table: empty in every variant, never in the key. `null` is
  `schema/wrong-type`; only whitespace, or an empty block scalar, is `text/empty`. A head is never empty.
- [x] A gap in a cell belongs to the part, also with several fields. The head (`lint/gap-in-table-head`) and the label
  (`lint/gap-in-table-label`) hold none.
- [x] The whole table is one unit with its label, and with the prompt when it is the first field printed. It never
  splits: one taller than a page fails with `layout/oversize` at its part.

| | `write` | `compact` | `solution` | `key` |
| --- | --- | --- | --- | --- |
| Open table | head, all rows | head, one empty row | head only; nothing if the part's `solution` holds a `table` block | nothing |
| Given table | values, blanks | the same | values, answers | answers under the part, in printed order |
| `label` | yes | yes | with its table | no |

A part with a table and no gap still needs a `solution` (`lint/missing-solution`).

## Decisions

| # | Decision | Tradeoff and way back |
| --- | --- | --- |
| T-01 | **One field, two forms of `rows`.** A number is an open table, a list a given one. Both go through the renderer, the layout checks and the student projection of the table block. | The IR keeps the number, since `compact` shortens only an open table. A list of `''` is not shortened. |
| T-02 | **A given table stays in the solution**, filled, where the field stands. The solution text follows the fields that stay, as after options (L-19), or takes the place of the first one that goes. | An author who repeats the table in `solution` prints it twice. |
| T-03 | **An open table gives way to a `table` block in the solution.** Only the kind of block decides, never its text or head. Otherwise its head stays, to say what was measured. | An unrelated table in the solution hides the head too. A key could override it. |
| T-04 | **`''` is written on purpose**, `null` is a forgotten value. The IR holds `{ type: blank }`, not an empty text, so no other field can become empty. | `''` used to be refused, so no document changes. In a solution's table it is allowed too, for one rule. |
| T-05 | **At most 20 empty rows**, so that head and rows fit on an A4 or Letter page with the default theme. | A longer series needs two fields. Splitting across pages with a repeated head could be added. |
| T-06 | **A grid around every cell**, in the stroke of the other writing fields. A row to write in is `field.table-row` high. The table is as wide as the column and its columns are equal, unless `widths` says otherwise, so they are the same in every variant. | A table block is only as wide as its cells need. A long text beside short numbers needs `widths`. |
| T-07 | **`transpose` stays**, as value tables are often printed across. An open one gets a column per row, and one in `compact`. | About 8 columns have room for handwriting. More are not refused before a column has no room at all. |
| T-08 | **No `caption`, no gap in the label.** The label is the lead-in of every field. As an open table may go in the solution, a gap there could go with it. | Can be loosened later without breaking a document. |
| T-09 | **An open table does not excuse a missing solution.** Nothing else would tell a forgotten one from an open task, and the reader of the solution learns what readings to expect. | One sentence more to write. Can be loosened later. |

## Later

- An open table that breaks across pages; references to a work table; rows that mix a given start with a number of
  empty ones.

## Tests

- `fixtures/invalid/`, one refusal each with its place: an open table of 0 rows, a cell that is `null`, an empty block scalar, a gap in the label.
- `fixtures/content/documents/physics/walk`: a value table and measurements, compared word by word in every variant;
  a gap's owner; the number and the height of the empty rows, from the layout markers.
- `fixtures/render/refused/documents/physics/worktable`: a word and a gap too wide for their cells, a column without
  room, and a table taller than a page with its prompt, each at its place.
- `test/leak.render.test.ts`: gaps in a work table's cells. Its header records the mutation probe.
