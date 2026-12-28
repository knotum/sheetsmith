# Prepare your first lesson

Take a finished German worksheet on adding fractions, change one exercise for your student
and hand it out. It is made for grade 6 and 20 minutes. The tasks are synthetic.

Run the commands from the Sheetsmith checkout after the [quickstart](../../README.md#quickstart).
Your own worksheets live in `my-sheets` beside it, so updating the tool never touches them.
For another subject, pick from the [finished lessons](../../README.md#adapt-a-finished-lesson).

## Copy the lesson

Search by subject, topic or title. Every word has to match.

```sh
pnpm sheetsmith list 'mathematik brüche' --root fixtures/content
```

The last line of the match is the path to copy from.

```sh
pnpm sheetsmith new maths/brueche-addieren --root ../my-sheets --from fixtures/content/documents/maths/brueche-addieren/document.yaml
```

This copies the [lesson](../../fixtures/content/documents/maths/brueche-addieren/document.yaml) into
your folder, which it creates if needed. The original stays as it is. If you already have a worksheet
of this name, the command stops with an error and changes nothing. If your folder does not have the
subject `maths` yet, the error gives the line to add to its config.

The lesson sets its own licence, `MIT`. Your copy keeps it and prints it in the footer. Other worksheets may
leave the licence to their config, so [check it](commands.md#copy-a-worksheet) when you copy one of those.

Then check the copy and build its PDFs:

```sh
pnpm sheetsmith check brueche-addieren --root ../my-sheets --require-key
pnpm sheetsmith build brueche-addieren --root ../my-sheets
```

`--require-key` also reports exercises without an entry in the answer key. The four PDFs are in
`../my-sheets/build/brueche-addieren/`, one page each:

| Exercise | Purpose |
| --- | --- |
| a) and b) | Practise the rule at the top; b) also needs simplifying |
| c) | Find a common mistake: adding numerators and denominators separately |
| d) | Use the rule in a word problem. Adapt this one to your student |

## Change only exercise d

Suppose a) to c) went well and the next lesson needs a harder d). Open
`../my-sheets/documents/maths/brueche-addieren/document.yaml` and find `id: wanderung` near the
end. Replace that part with this one, with the same indentation:

```yaml
  - part:
      id: wanderung
      prompt: |
        Eine Gruppe wandert $\frac{3}{4}$ Stunde bis zum See und dann $\frac{5}{6}$ Stunde bis zur Hütte.
        Wie viele Stunden wandert sie insgesamt? Schreibe das Ergebnis als gemischte Zahl.
      work: { squares: 30mm }
      solution: |
        Der gemeinsame Nenner ist 12. Erweitere $\frac{3}{4}$ mit 3 und $\frac{5}{6}$ mit 2:

        $$\frac{3}{4} + \frac{5}{6} = \frac{9}{12} + \frac{10}{12} = \frac{19}{12} = 1\frac{7}{12}$$
      result: Die Gruppe wandert insgesamt $1\frac{7}{12}$ Stunden.
```

- Always change `prompt`, `solution` and `result` together. `check` does not do the maths.
- Keep the `id`. It is a fixed name and is not printed.
- Leave the other parts alone, and exercises a) to c) stay as they were.

## See your changes

While you try things out, let Sheetsmith rebuild the student copy after every save:

```sh
pnpm sheetsmith watch brueche-addieren --root ../my-sheets --variant write
```

Open `../my-sheets/build/brueche-addieren/brueche-addieren.pdf`. Once `Waiting for changes…`
appears, you can stop with Ctrl-C. For a single change, one build is enough:

```sh
pnpm sheetsmith build brueche-addieren --root ../my-sheets --variant write
```

Both update only the student copy. When you are done, run `check` and `build` as
[above](#copy-the-lesson), then read the solution and the key too.

## Add a name line

The lesson has no line for a name. In `document.yaml`, change `header_fields: []` to:

```yaml
header_fields: [name]
```

`[name, date]` adds the date. The line appears on page 1 of the student copies only.

On A4 the sheet still fits on one page. For Letter, set `squares` to `15mm` in a) and b)
and to `25mm` in d). Pass `--paper letter` to both `build` and `handout` for this lesson.
To use Letter for the whole folder, set `paper: letter` at the top level of
`../my-sheets/sheetsmith.config.yaml` instead.

## Keep it on one page

`max_pages` in the lesson allows one page for the student copy. On A4, if you set `squares: 60mm` in d),
the build stops with `layout/page-budget`. Add `--png` to see why:

```sh
pnpm sheetsmith build brueche-addieren --root ../my-sheets --variant write --png
```

It names two images in `../my-sheets/build/brueche-addieren/overflow/write/`: `page-1.png` is the
last allowed page, `page-2.png` the first one too many. Here d) has moved to the second page. Then either:

- make a writing space smaller, for example `squares: 30mm` in d), or
- allow a second page with `write: 2` in `max_pages`.

The images are for you, not for students. The next build removes them. See
[page budgets](commands.md#page-budgets-and-the-page-report) for the details.

## Place a rule at the top

This lesson uses `items`: one list of exercises a), b), c) without numbered problems. A `note`
as its first entry stands above all exercises.

With `problems`, each numbered problem has its own `items`, and nothing but `lead` and `given` can
stand before Problem 1. Put the note first in the `items` of the problem that needs it:

```yaml
problems:
  - id: ueben
    title: Üben
    items:
      - note:
          kind: rule
          text: Suche zuerst einen gemeinsamen Nenner.
      - part:
          id: achtel
          prompt: Berechne $\frac{1}{2} + \frac{1}{8}$.
          work: { squares: 20mm }
          solution: $\frac{4}{8} + \frac{1}{8} = \frac{5}{8}$
          result: $\frac{5}{8}$
```

It is then printed below the heading “Aufgabe 1 · Üben”. A document has `items` or `problems`,
not both. For a short lesson with one topic, stay with `items`.

## Hand it out

```sh
pnpm sheetsmith handout brueche-addieren --root ../my-sheets
```

The new folder `../my-sheets/handout/brueche-addieren/` holds only the student PDF. Before you share it:

1. Open the PDF and read every page.
2. Print the text inside it, including what you cannot see on the page:

   ```sh
   pnpm sheetsmith inspect ../my-sheets/handout/brueche-addieren/brueche-addieren.pdf
   ```

3. Look for your answers in the title, the page text and the alt texts, where formulas appear as LaTeX.
   Here, only the example in the rule shows a finished sum. In c), the wrong sum is part of the task.

The report stays on your computer. It does not search for answers, so you decide.
[Read what is inside the PDF](handout.md#read-what-is-inside-the-pdf) explains each section and its limits.

Then print the PDF or share that folder. **Never share `build/` or `document.yaml`.** Both contain
the answers.

After a change, run `handout` again. It creates `brueche-addieren_2` and keeps the first handout.
Check the new PDF in the same way, with its new path.

## Base the next lesson on this one

First decide whether to edit the worksheet or copy it.

| Situation | Do this |
| --- | --- |
| You correct a mistake or adjust a lesson you are still preparing | Edit it in place. Earlier handouts stay as they are |
| Another student or a new school year needs a different version | Copy it. The old exercises and answers stay available |
| The lesson is one of the samples in the checkout | Copy it, so an update of the tool does not get in the way |

To copy, find last year's lesson in your own folder, then use its path with a new name.

```sh
pnpm sheetsmith list 'brüche' --root ../my-sheets
pnpm sheetsmith new maths/brueche-addieren-2 --root ../my-sheets --from ../my-sheets/documents/maths/brueche-addieren/document.yaml
```

Change the `title` and the exercises in the new `document.yaml`. The first lesson keeps its content.
`new` never overwrites a worksheet. If the name is taken, it stops with `new/exists`, so choose another one.
See [what is copied](commands.md#copy-a-worksheet).

## Add a second subject

A new folder knows only the subject of its first worksheet. Before you copy the physics lesson, add its line
under `subjects` in `../my-sheets/sheetsmith.config.yaml`.

```yaml
subjects:
  maths: { en: Maths, de: Mathematik }
  physics: { en: Physics, de: Physik }
```

```sh
pnpm sheetsmith new physics/widerstand --root ../my-sheets --from fixtures/content/documents/physics/widerstand/document.yaml
```

If you forget the line, nothing is created and the error shows the line to add.

Next, [choose other writing spaces](authoring.md#writing-space-and-page-breaks) or
[change the colours](themes.md).
