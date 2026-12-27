# Hand out student copies

`handout` builds the student PDFs of one worksheet and puts them in a new folder
that holds nothing else. Share that folder, never `build/`, which also holds
solutions, answer keys and files with answers.

Run the example from the tool checkout after the [quickstart setup](../../README.md#quickstart):

```sh
pnpm sheetsmith handout pendulum --root fixtures/content
```

```text
Handout: fixtures/content/handout/pendulum
  pendulum.pdf (write, 1 page)
Created 1 student PDF. Read the pages before you share the folder.
```

Open the PDF in the folder it names and read every page. Then [inspect the file](#read-what-is-inside-the-pdf).
For this first handout, run

```sh
pnpm inspect:pdf fixtures/content/handout/pendulum/pendulum.pdf
```

Compare the page text, alt texts and metadata with the teacher's copy before sharing. The report
cannot tell which text gives an answer away. On later runs use the new path printed by `handout`.

## Options

| Option | Effect |
| --- | --- |
| `--variant write\|compact` | Selects a student variant; repeat for both. Default: `write` |
| `--root <dir>` | Selects the content root |
| `--paper a4\|letter` | Overrides the config's paper size |
| `--out <new-directory>` | Creates this folder instead, relative to the working directory |
| `--png` | Also writes [private review images](#review-images), never into the handout |
| `--format text\|json` | Prints text (the default) or JSON |

Choose `write` for work on the page. With `compact`, give students separate paper. For example, an
[open table for measurements](authoring.md#tables-to-fill-in) shows one row for them to copy,
even when the task asks for several readings.

One slug is required. `solution` and `key` are refused, and `publish` in the config or
the document has no effect here. Typst holds the PDFs to PDF/UA-1, as in
[`build`](commands.md#build-pdfs).

## Review images

Add `--png` to look at the pages as images without a second build:

```sh
pnpm sheetsmith handout pendulum --root fixtures/content --png
```

As the first handout of the worksheet, this prints:

```text
Handout: fixtures/content/handout/pendulum
  pendulum.pdf (write, 1 page)
Created 1 student PDF. Read the pages before you share the folder.
Private review images, not in the handout. Do not share them or their folder:
  fixtures/content/build/pendulum/pendulum-1.png (write)
```

The images come from the same build as the PDFs, one per page of each variant you selected. They stay
in `build/<slug>/`, beside files with answers, and take their names from the config's `suffixes`. The
next build or handout of the worksheet can replace or remove them. They do not show alt texts or
metadata, so also [read what is inside the PDF](#read-what-is-inside-the-pdf).

## Folder and file names

Without `--out`, the folder is `handout/<slug>/` in the content root. If that name is
taken, the next free one of `<slug>_2`, `<slug>_3` and so on is used, so running the
command again never changes an earlier handout. The underscore keeps a second handout of
`quiz` (`quiz_2`) apart from a worksheet called `quiz-2`. A number that would give the
name of another worksheet in the content root is left out. The highest number is not
always the newest: a deleted folder's name is used again. Share the folder the command
printed.

`--out` must name a folder that does not exist yet, inside one that does. An existing
folder, file or link is refused with `handout/exists`, even an empty folder. A place in
the content root's `build/` or `documents/` is refused with `handout/folder`. So are the
content root's `handout/` itself, in upper or lower case, and a place inside one of the
folders in it. A new folder directly in `handout/` is fine.

The files are always `<slug>.pdf` for `write` and `<slug>-compact.pdf` for `compact`.
The config's `suffixes` do not apply: they name the files in `build/`, and a mistake
there could give a student copy the name of a solution or the reverse. The command
takes the PDFs its own build reports for each variant and never searches a folder.

Only you can open the new folder (mode `700`). Change that yourself if others on the
same machine need it.

If you keep your content in Git, put these lines into a `.gitignore` in the content root:

```gitignore
/build/
/handout/
```

The slash at the start limits them to these two folders. Without it, Git would also
leave out a worksheet or subject called `handout`.

## Use it in a script

```sh
pnpm --silent sheetsmith handout pendulum --root fixtures/content --variant write --variant compact --format json
```

`--silent` keeps pnpm's own lines out of the output. After the first example this prints:

```json
{
  "root": "fixtures/content",
  "slug": "pendulum",
  "handout": "fixtures/content/handout/pendulum_2",
  "files": [
    {
      "variant": "write",
      "file": "fixtures/content/handout/pendulum_2/pendulum.pdf",
      "pages": 1
    },
    {
      "variant": "compact",
      "file": "fixtures/content/handout/pendulum_2/pendulum-compact.pdf",
      "pages": 1
    }
  ],
  "errors": [],
  "notes": []
}
```

With `--png` the report also has `previews`, one entry per variant:

```json
"previews": [
  { "variant": "write", "pngs": ["fixtures/content/build/pendulum/pendulum-1.png"] }
]
```

These are the private review images in page order. Share only what `files` lists. Without `--png` the
field is missing. On an error it is empty, even if some images were written.

Paths are relative to the working directory. On an error, `handout` is `null`, `files`
is empty and `errors` lists the diagnostics in the form `check` uses. `notes` can name
[unfinished worksheets](commands.md#unfinished-worksheets-beside-it); nothing of them is in the handout. Exit status is 0
for a complete handout, 1 for an error and 2 for invalid usage, which prints to standard
error only.

## When it fails

There is a complete handout or none. If one of two variants fails, neither is handed
out. Fix the error at the place it names and run the command again.

| Code | What to do |
| --- | --- |
| `build/busy` | Another `build`, `check` or `handout` uses this content root. Wait until it has finished |
| `build/lock` | Make sure `build/` is a folder you can write to, then run `handout` again |
| `handout/exists` | Choose a new name for `--out`, or leave it out |
| `handout/folder` | Create the folder above the one in `--out`, or choose a place outside `build/`, `documents/` and earlier handouts |
| `handout/write` | Check permissions and free space where the handout goes |

Look up other diagnostics in the [error reference](error-codes.md).

The command builds in `build/<slug>/` like `build` with the same variants. It replaces those PDFs
and `pages.json` there and removes the variants' earlier PNGs. With `--png` it writes new ones, or the
[pages at the limit](commands.md#see-what-does-not-fit) if only the page budget failed. PDFs and PNGs
of other variants normally stay in place. See [when older output moves or is removed](commands.md#build-pdfs).
If the check fails, the command normally clears the document's PDFs and PNGs from
`build/`, including solutions. A [`build/cleanup-skipped` note](commands.md#check-content)
means older copies may remain. Keep those files private and share only a fresh handout.

If the command is killed while it copies, an empty folder or a hidden
`.sheetsmith-handout-*` folder can remain. Delete it. No folder with a visible name ever
holds half a handout.

## Read what is inside the PDF

A PDF also holds text you do not see on the page. In a source checkout, print it for one
of your own files:

```sh
pnpm inspect:pdf fixtures/content/handout/pendulum/pendulum.pdf
```

The report starts with the file and its page count, then lists:

| Section | What to look for |
| --- | --- |
| Document properties, Custom properties, XMP metadata | Title, authors, dates and any added keys |
| Bookmarks | Headings, which a PDF viewer lists beside the page |
| Page n: text with header and footer | All text of the page. Fractions and other formulas come out in pieces |
| Page n: tagged reading order, [alt text] | The page's tagged text in the order of its tags, with alt texts in brackets. Header and footer are not part of it |
| Alt texts, Actual texts | Every description or replacement text in the file, in quotes. Alt texts of formulas are LaTeX. `\u{a0}` is a no-break space, as in “Figure 1” |
| Links and annotations, Attachments | Targets, notes and file names. Attachments are not opened |
| Limits | What this report could not read, such as a PDF without tags |

The creation date follows the [worksheet revision](../dev/architecture.md#revision-and-reproducibility).
Without a revision, you can see 1 January 1970 in the PDF properties. Use the folder name printed
by the latest successful `handout` command to pick the new copy.

Use the tagged reading order to locate blanks. For a table with three gaps you may see
three `[[Lücke]]` entries there and **six** copies of `[Lücke]` under **Alt texts**.
The PDF can store the same label in its structure and in the page content. The report
lists both copies so you can check each one.

Compare the report with your answers. The command does not search for answers and does
not approve a file. It cannot read text inside images or text drawn as shapes, so look at
the pages too. The report of a teacher PDF contains the answers, so do not share it.

The reading order is not a screen reader test. Screen readers use the same tags, but differ in how
they speak formulas, tables and replacement texts. The report shows the characters on the page and
lists replacement texts separately. It does not show headings, lists or table structure. To know how
a sheet sounds, listen to it with the student's own software.

Add `--format json` for a script, and call `pnpm --silent inspect:pdf` to keep pnpm's own
line out of the output. In JSON, `readingOrder` is `null` for a PDF without tags.

The command reads one local file and writes no files. It is not part of the `sheetsmith`
command and needs the checkout's development dependencies (`pnpm install`). Exit status 0
only means that the report was printed. Status 1 means the file could not be read, for
example because it is missing, damaged or needs a password. Status 2 means invalid usage,
such as a URL or two files. Both errors print to standard error only.

## What it cannot check

When building a student PDF, Sheetsmith leaves out `solution`, `result`, `answer`, `hints`,
`mistakes`, gap answers, the marks that identify correct choices and which pairs match. It cannot tell when your own text
gives an answer away. Check the following before you share the file.

- **Answers in the wrong place:** in a prompt, title, caption, table, given value,
  starter code, field label, or a [code listing](authoring.md#code-listings) outside a solution,
  for example in a comment.
- **Alt text** of figures. It is not visible on the page, but screen readers read it and
  anyone can extract it. Describe what the figure shows, not the answer. For a chart, see the
  [tip with an example](agent-guide.md#1-create-the-file).
- **Figures** with answers drawn into them. Text in an SVG can be searched and copied.
- **Metadata and footer:** the PDF contains the title and the `authors`, and the footer
  what the theme prints, by default with a revision stamp. File names contain the slug,
  so avoid one like `test-answers-7b`.

[Read what is inside the PDF](#read-what-is-inside-the-pdf) shows the parts you cannot see
on the page.

The folder is an ordinary one. Files you add to it later are not checked, and other
programs with your permissions can change it. Create a new handout after every change
to the worksheet instead of replacing single files.
