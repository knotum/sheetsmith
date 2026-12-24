# Build your first worksheet

Create a finished sample worksheet, print it with and without the answers, then make it
your own. Run the commands from a Sheetsmith checkout after the
[quickstart](../../README.md#quickstart).

## Create it

Pick a folder for your worksheets. This example uses `my-sheets` beside the checkout. The
command creates the folder if it does not exist.

```sh
pnpm sheetsmith new maths/class-trip --root ../my-sheets
```

`maths` is the subject and `class-trip` the worksheet's short name. Add `--lang de` for a
German worksheet.

## Build it

The command prints these two lines for you to copy:

```sh
pnpm sheetsmith check class-trip --root ../my-sheets
pnpm sheetsmith build class-trip --root ../my-sheets
```

`check` finds mistakes in the text. `build` writes four PDFs to
`../my-sheets/build/class-trip/`:

| File | Contents |
| --- | --- |
| `class-trip.pdf` | Two problems with writing space, for students |
| `class-trip-compact.pdf` | The same without writing space, for students |
| `class-trip-solution.pdf` | Worked solutions with highlighted results |
| `class-trip-key.pdf` | The results only |

**Give students only the first two PDFs.** The rest of the `build` folder contains answers.
If you keep your worksheets in Git, add `build/` to `.gitignore`. Each `document.yaml` holds the
answers too, so do not give students access to the repository.

## Change an exercise

Open `../my-sheets/documents/maths/class-trip/document.yaml` in a text editor and find this
part:

```yaml
- part:
    id: duration
    prompt: |
      How many minutes does the train journey take?
    work: { lines: 2 }
    solution: |
      It is 20 minutes from 8:40 to 9:00 and another 25 minutes to 9:25.
    result: The journey takes 45 minutes.
```

Change `lines: 2` to `lines: 4`, keep the indentation and run both commands again.
`class-trip.pdf` now has four writing lines there. The other three PDFs look the same,
because only the first has writing space.

To write your own exercise, replace `prompt`, `solution` and `result` together. The student
PDFs leave out `solution` and `result`, but print everything in `prompt`. Then adapt `title`,
`topic`, `level`, `lead` and `given` at the top of the file.

If `check` reports an error, it names the line and the column, and a `hint:` says what to change.

## What the command created

Besides the worksheet, a new folder gets a `sheetsmith.config.yaml` with the settings all its
worksheets share:

```yaml
# The settings of every worksheet in this folder. A new subject gets a line under subjects.
tool: 0.0.0
lang: en
subjects:
  maths: { en: Maths, de: Mathematik }
```

For the next worksheet, run `new` again with the same `--root` and another short name. For
another subject, first add a line such as `physics: { en: Physics, de: Physik }` under `subjects`.

Next, [add a problem](authoring.md#documents-problems-and-parts),
[write a formula](text-math.md#formulas), [choose the writing space](authoring.md#writing-space-and-page-breaks)
or see [every option of `new`](commands.md#create-a-worksheet).
