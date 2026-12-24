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

Open the PDF in the folder it names and read every page. Then send or print it.

## Options

| Option | Effect |
| --- | --- |
| `--variant write\|compact` | Selects a student variant; repeat for both. Default: `write` |
| `--root <dir>` | Selects the content root |
| `--paper a4\|letter` | Overrides the config's paper size |
| `--out <new-directory>` | Creates this folder instead, relative to the working directory |
| `--format text\|json` | Prints text (the default) or JSON |

One slug is required. `solution` and `key` are refused, and `publish` in the config or
the document has no effect here. Typst holds the PDFs to PDF/UA-1, as in
[`build`](commands.md#build-pdfs).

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

Paths are relative to the working directory. On an error, `handout` is `null`, `files`
is empty and `errors` lists the diagnostics in the form `check` uses. Exit status is 0
for a complete handout, 1 for an error and 2 for invalid usage, which prints to standard
error only.

## When it fails

There is a complete handout or none. If one of two variants fails, neither is handed
out. Fix the error at the place it names and run the command again.

| Code | What to do |
| --- | --- |
| `build/busy` | Another `build`, `check` or `handout` uses this content root. Wait until it has finished |
| `handout/exists` | Choose a new name for `--out`, or leave it out |
| `handout/folder` | Create the folder above the one in `--out`, or choose a place outside `build/`, `documents/` and earlier handouts |
| `handout/write` | Check permissions and free space where the handout goes |

The command builds in `build/<slug>/` like `build` with the same variants and without `--png`.
It replaces those PDFs and `pages.json` there and removes the variants' earlier PNGs. PDFs and
PNGs of other variants stay. A failed check removes all of the document's PDFs and PNGs from
`build/`, including solutions. Build them again when you need them.

If the command is killed while it copies, an empty folder or a hidden
`.sheetsmith-handout-*` folder can remain. Delete it. No folder with a visible name ever
holds half a handout.

## What it cannot check

The command leaves out what the format marks as an answer: `solution`, `result`,
`answer`, `hints`, `mistakes`, gap answers and correct choices. It does not understand
your text. Check these yourself, as they reach students exactly as written:

- **Answers in the wrong place:** in a prompt, title, caption, table, given value,
  starter code or field label.
- **Alt text** of figures. It is not visible on the page, but screen readers read it and
  anyone can extract it. Describe what the figure shows, not the answer.
- **Figures** with answers drawn into them. Text in an SVG can be searched and copied.
- **Metadata and footer:** the PDF contains the title and the `authors`, and the footer
  what the theme prints, by default with a revision stamp. File names contain the slug,
  so avoid one like `test-answers-7b`.

The folder is an ordinary one. Files you add to it later are not checked, and other
programs with your permissions can change it. Create a new handout after every change
to the worksheet instead of replacing single files.
