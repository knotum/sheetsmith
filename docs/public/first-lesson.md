# Prepare your first lesson

Take a finished German worksheet on adding fractions, change one exercise for your student
and hand it out. It is made for grade 6 and 20 minutes. The tasks are synthetic.

If you have not installed Sheetsmith yet, [do that first](index.md#install-sheetsmith). Run the commands in your folder
for worksheets. In a new terminal, type `cd my-sheets` first. If you have no such folder, make one and go into it:

```sh
mkdir my-sheets
cd my-sheets
```

For another subject, pick from the [finished lessons](../../README.md#adapt-a-finished-lesson).

## Copy the lesson

Create a worksheet with the name of the lesson. It holds a sample that you replace in the next step.

```sh
sheetsmith new maths/brueche-addieren --lang de
```

If you already have a worksheet of this name, the command stops with an error and changes nothing. If your
folder does not have the subject `maths` yet, the error gives the line to add to its config.

1. Open the [finished lesson](../../fixtures/content/documents/maths/brueche-addieren/document.yaml) on GitHub and
   copy its whole text. The button _Copy raw file_ above the text does that.
2. In `my-sheets`, open `documents/maths/brueche-addieren/document.yaml` in a text editor.
3. Select everything in it, paste the lesson over it and save the file. Nothing of the sample stays.

The lesson sets its own licence, `MIT`, which is printed in the footer. The first line, which starts with `#`, is a
comment and is not printed.

Then check the lesson and build its PDFs:

```sh
sheetsmith check brueche-addieren --require-key
sheetsmith build brueche-addieren
```

`--require-key` also reports exercises without an entry in the answer key. The four PDFs are in
`build/brueche-addieren/`, one page each:

| Exercise | Purpose |
| --- | --- |
| a) and b) | Practise the rule at the top; b) also needs simplifying |
| c) | Find a common mistake: adding numerators and denominators separately |
| d) | Use the rule in a word problem. Adapt this one to your student |

If the page shows a class trip to a museum, the sample is still in the file. Repeat steps 1 to 3.

## Change only exercise d

Suppose a) to c) went well and the next lesson needs a harder d). Open
`documents/maths/brueche-addieren/document.yaml` and find `id: wanderung` near the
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
sheetsmith watch brueche-addieren --variant write
```

Open `build/brueche-addieren/brueche-addieren.pdf`. Once `Waiting for changes…`
appears, you can stop with Ctrl-C. For a single change, one build is enough:

```sh
sheetsmith build brueche-addieren --variant write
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
`sheetsmith.config.yaml` instead.

## Keep it on one page

`max_pages` in the lesson allows one page for the student copy. On A4, if you set `squares: 60mm` in d),
the build stops with `layout/page-budget`. Add `--png` to see why:

```sh
sheetsmith build brueche-addieren --variant write --png
```

It names two images in `build/brueche-addieren/overflow/write/`: `page-1.png` is the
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
sheetsmith handout brueche-addieren
```

The new folder `handout/brueche-addieren/` holds only the student PDF. Before you share it:

1. Open the PDF and read every page.
2. Print the text inside it, including what you cannot see on the page:

   ```sh
   sheetsmith inspect handout/brueche-addieren/brueche-addieren.pdf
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

To copy, find last year's lesson. Every word has to match its subject, topic or title.

```sh
sheetsmith list 'mathematik brüche'
```

The last line of the match is the path to copy from. Use it with a new name:

```sh
sheetsmith new maths/brueche-addieren-2 --from documents/maths/brueche-addieren/document.yaml
```

Change the `title` and the exercises in the new `document.yaml`. The first lesson keeps its content.
`new` never overwrites a worksheet. If the name is taken, it stops with `new/exists`, so choose another one.
See [what is copied](commands.md#copy-a-worksheet).

## Add a second subject

A new folder knows only the subject of its first worksheet. Before you take over the
[physics lesson](../../fixtures/content/documents/physics/widerstand/document.yaml), add its line
under `subjects` in `sheetsmith.config.yaml`.

```yaml
subjects:
  maths: { en: Maths, de: Mathematik }
  physics: { en: Physics, de: Physik }
```

```sh
sheetsmith new physics/widerstand --lang de
```

If you forget the line, nothing is created and the error shows the line to add. Then replace the sample with the
lesson, as [above](#copy-the-lesson). The physics lesson starts with a line for editors, `# yaml-language-server: …`.
[Delete that line](commands.md#a-line-for-editors). Sheetsmith works with or without it.

Next, [choose other writing spaces](authoring.md#writing-space-and-page-breaks) or
[change the colours](themes.md).
