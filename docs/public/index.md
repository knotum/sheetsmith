# Build your first worksheet

Install Sheetsmith, create a finished sample worksheet, make it your own and print a copy for
your students. You need a computer with macOS or Linux. Windows is
[not supported yet](install.md#what-your-computer-needs).

If an AI agent does the writing, [give it a brief](agent-guide.md#copy-this-brief) instead.

## Install Sheetsmith

Sheetsmith has no window of its own. You type commands into a terminal, a window for text.

1. Open a terminal. On macOS, press Command and Space, type `Terminal` and press Enter. On Linux,
   search for `Terminal` among your programs.
2. Copy this line, paste it into the terminal and press Enter:

   ```sh
   curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh
   ```

It downloads about 80 MB and installs Sheetsmith for your user account. It asks no questions and
needs no password. [Install, update and remove](install.md) says what it changes on your computer
and how to read the script first.

At the end, the script says `Sheetsmith … is ready.` with the version. Its last lines name the next step.
On most computers, you see this among them:

```text
Open a new terminal. There you can type:
  sheetsmith --help
```

Then close this terminal and open a new one, as in step 1. To see that it worked, type:

```sh
sheetsmith --version
```

This prints just the version number. If the terminal does not find the command or the installation failed,
[find out why](install.md#if-something-goes-wrong).

## Create it

Make a folder for your worksheets, go into it and create the first one:

```sh
mkdir my-sheets
cd my-sheets
sheetsmith new maths/class-trip --lang en
```

A new terminal starts in your home folder, so `my-sheets` is there. Run the other commands on this page
in `my-sheets` too. After you open another terminal, type `cd my-sheets` first.

`maths` is the subject and `class-trip` the worksheet's short name. `--lang en` gives you
the English example below even if your folder defaults to German. Use `--lang de` for a
German worksheet.

## Build it

The command prints these two lines for you to copy:

```sh
sheetsmith check class-trip
sheetsmith build class-trip
```

`check` finds mistakes in the text. `build` writes four PDFs to `build/class-trip/`:

| File | Contents |
| --- | --- |
| `class-trip.pdf` | Two problems with writing space, for students |
| `class-trip-compact.pdf` | The same without writing space, for students |
| `class-trip-solution.pdf` | Worked solutions with highlighted results |
| `class-trip-key.pdf` | The results only |

To see them, type `open .` on macOS or `xdg-open .` on Linux. This shows `my-sheets` in the Finder or your file
manager. There, open `build` and then `class-trip`.

**Never share the `build` folder.** It contains answers. When the worksheet is ready,
[create a handout](#hand-it-out).

## Change an exercise

In `my-sheets`, open `documents/maths/class-trip/document.yaml` in a text editor, such as TextEdit on
macOS. A word processor such as Word does not work. Find this part:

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

Change `lines: 2` to `lines: 4`. Keep the spaces at the start of the line. Save the file, then run
`check` and `build` again. `class-trip.pdf` now has four writing lines there. The other three PDFs look
the same, because only the first has writing space.

To skip the commands while you edit, let Sheetsmith
[rebuild after every save](commands.md#rebuild-while-you-edit).

To write your own exercise, replace `prompt`, `solution` and `result` together. The student
PDFs leave out `solution` and `result`, but print everything in `prompt`. Then adapt `title`,
`topic`, `level`, `lead` and `given` at the top of the file.

If `check` reports an error, it names the place, and a `hint:` says what to change. For example,
`document.yaml:45:11` means line 45, column 11. The mistake can also be in the line before.
Until you correct it, `build` removes the PDFs of this worksheet. The next successful build writes them again.

## Hand it out

```sh
sheetsmith handout class-trip
```

This builds the student copy afresh and puts it in a new folder that holds nothing else:

```text
Handout: handout/class-trip
  class-trip.pdf (write, 1 page)
Created 1 student PDF. Read the pages before you share the folder.
```

Open the PDF in this folder of `my-sheets` and read every page. A PDF also holds text that you do not see
there, so [inspect it](handout.md#read-what-is-inside-the-pdf) too. For the first handout, run:

```sh
sheetsmith inspect handout/class-trip/class-trip.pdf
```

Compare its text, alt texts and metadata with your solutions. The report lists the contents.
You decide whether they give away any answers.

Then print the PDF at its actual size (100%), or share the checked student folder and nothing else.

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
tool: 0.2.0
lang: en
subjects:
  maths: { en: Maths, de: Mathematik }
```

<!-- x-release-please-end -->

`tool` is the version of Sheetsmith this folder uses. It stays the same after an [update](install.md#update)
until you [upgrade the project](commands.md#upgrade-a-project).

For the next worksheet, run `new` again in `my-sheets` with another short name. For
another subject, first add a line such as `physics: { en: Physics, de: Physik }` under `subjects`.

To reuse a worksheet later, first decide whether to
[edit it or copy it](first-lesson.md#base-the-next-lesson-on-this-one).

Next, [prepare a finished German lesson](first-lesson.md),
[add a problem](authoring.md#documents-problems-and-parts),
[write a formula](text-math.md#formulas), [choose the writing space](authoring.md#writing-space-and-page-breaks)
or see [every option of `new`](commands.md#create-a-worksheet).
