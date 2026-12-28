# Build your first worksheet

Create a finished sample worksheet, print it with and without the answers, then make it
your own. Run the commands from a Sheetsmith checkout after the
[quickstart](../../README.md#quickstart).

To start from a complete German lesson instead, [pick one](../../README.md#adapt-a-finished-lesson) and
[prepare it for your student](first-lesson.md). If an AI agent does the writing,
[give it a brief](agent-guide.md#copy-this-brief).

## Create it

Pick a folder for your worksheets. This example uses `my-sheets` beside the checkout. The
command creates the folder if it does not exist.

```sh
pnpm sheetsmith new maths/class-trip --lang en --root ../my-sheets
```

`maths` is the subject and `class-trip` the worksheet's short name. `--lang en` gives you
the English example below even if your folder defaults to German. Use `--lang de` for a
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

**Never share the `build` folder.** It contains answers. When the worksheet is ready,
[create a handout](#hand-it-out).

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

To skip the commands while you edit, let Sheetsmith
[rebuild after every save](commands.md#rebuild-while-you-edit).

To write your own exercise, replace `prompt`, `solution` and `result` together. The student
PDFs leave out `solution` and `result`, but print everything in `prompt`. Then adapt `title`,
`topic`, `level`, `lead` and `given` at the top of the file.

If `check` reports an error, it names the line and the column, and a `hint:` says what to change.

## Hand it out

```sh
pnpm sheetsmith handout class-trip --root ../my-sheets
```

This builds the student copy afresh and puts it in a new folder that holds nothing else:

```text
Handout: ../my-sheets/handout/class-trip
  class-trip.pdf (write, 1 page)
Created 1 student PDF. Read the pages before you share the folder.
```

Open the PDF and read every page. Also [inspect the PDF](handout.md#read-what-is-inside-the-pdf)
in the folder the command just named. For the first handout, run

```sh
pnpm sheetsmith inspect ../my-sheets/handout/class-trip/class-trip.pdf
```

Compare its text, alt texts and metadata with your solutions. The report lists the contents.
You decide whether they give away any answers. Share only the checked student folder.

After a change, run `handout` again. It creates `class-trip_2` and leaves the first folder
as it is. Inspect the new path. Add `--variant write --variant compact` for both student
PDFs and [check each one](handout.md#what-it-cannot-check).

If you keep your worksheets in Git, add `/build/` and `/handout/` to a `.gitignore` in
`my-sheets`. Each `document.yaml` holds the answers too, so do not give students access to the
repository.

## What `new` created

Besides the worksheet, a new folder gets a `sheetsmith.config.yaml` with the settings all its
worksheets share:

<!-- x-release-please-start-version -->

```yaml
# The settings of every worksheet in this folder. A new subject gets a line under subjects.
tool: 0.0.0
lang: en
subjects:
  maths: { en: Maths, de: Mathematik }
```

<!-- x-release-please-end -->

For the next worksheet, run `new` again with the same `--root` and another short name. For
another subject, first add a line such as `physics: { en: Physics, de: Physik }` under `subjects`.

To reuse a worksheet later, first decide whether to
[edit it or copy it](first-lesson.md#base-the-next-lesson-on-this-one).

Next, [add a problem](authoring.md#documents-problems-and-parts),
[write a formula](text-math.md#formulas), [choose the writing space](authoring.md#writing-space-and-page-breaks)
or see [every option of `new`](commands.md#create-a-worksheet).
