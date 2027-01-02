# Commands and output

Run the examples in your worksheet folder after the [installation](install.md). They use the worksheet
`class-trip` from [your first worksheet](index.md#create-it). `sheetsmith --help` lists the implemented
commands: `setup`, [`update`](install.md#update), [`upgrade`](#upgrade-a-project), `new`, `list`, `check`,
`build`, `watch`, `handout` and `inspect`. There is no
publishing command yet.

For one command, add `--help` or `-h`:

```sh
sheetsmith check --help
```

This prints the command's usage, options, defaults and examples to copy. It runs nothing else, even if other
arguments are wrong, and the exit status is 0. To use the text `--help` as a value, attach it with `=`, as in
`--title='--help'`. After a separate `--`, it is an ordinary argument.

The examples in the help follow one worksheet too. Start in an empty folder with the
first example of `new --help`. The examples for `update` work in any folder and need a network connection.
`inspect` reads the PDF that the first example of `handout --help` creates, so run that one before it.

Right after an option that lacks its value, as in `build --variant --help`, the request is ambiguous. It may
still end as a usage error with status 2. Give the value or leave the option out.

## Check the tool version

```sh
sheetsmith --version
```

This prints the default version in any folder. To see which version a project uses, read `tool` in its
`sheetsmith.config.yaml`. For example, after you [update Sheetsmith](install.md#update) from 0.1.0 to 0.2.0,
a project that says `tool: 0.1.0` keeps building with 0.1.0. A new project starts with 0.2.0.

The installed command finds the nearest config in this folder or above it. With `--root`, it reads the config
in the folder you name. It runs `check`, `build`, `watch`, `handout`, `list` and `new` in an existing project with
that exact version. This works offline and leaves the default alone.

If the version is missing, the command stops with `config/tool-version` before it builds or removes anything.
Follow the hint to install that exact version. An installer makes its version the default, so run the second
line in the hint to put the previous default back. You can also [upgrade the project](#upgrade-a-project)
if you want to use a newer version you already have.

## Upgrade a project

Stop any running `watch` with Ctrl-C before changing the version. Keep a private copy of the folder so that you
can compare the pages. In the original folder, preview the change and then apply it.

```sh
sheetsmith upgrade --dry-run
sheetsmith upgrade
```

Both commands show the previous and target versions. You can add `--root <dir>` to either command.
Only `tool` in that project's `sheetsmith.config.yaml` changes. Comments, formatting, worksheets, builds and
handouts stay as they are. This works offline even if the old version is missing. If the project needs
a newer version than your default, [update Sheetsmith](install.md#update) first. If the config itself is a
symbolic link, replace it with a private copy before changing the pin.

In a shared folder, ask the file's owner to run the upgrade. The command replaces the config and stops if
it cannot keep its owner, group and basic permissions. Check any special access rules afterwards.

Then check and rebuild all the worksheets in the project.

```sh
sheetsmith check
sheetsmith build --png
```

Compare the page counts, page breaks and answer keys with those in your copy. Existing handouts keep
their old PDFs. Make a fresh [handout](handout.md) for anything you want to share.

## Create a worksheet

```sh
sheetsmith new maths/percentages
sheetsmith new maths/ausflug --lang de --title 'Ausflug ins Museum'
```

`new <subject>/<slug>` writes `documents/<subject>/<slug>/document.yaml`: a complete sample
worksheet to edit. It then prints the `check` and `build` commands to run next. Both names use
lower-case letters a-z, digits and single hyphens, and start with a letter.

| Option | Effect |
| --- | --- |
| `--root <dir>` | Selects the content root, or the folder for a new one |
| `--lang de\|en` | Language of the sample. Default: the config's `lang`, or `en` in a new root |
| `--title <text>` | Replaces the sample's title. Write `--title='-5 degrees'` if it starts with a hyphen |
| `--from <document.yaml>` | [Copies a worksheet](#copy-a-worksheet) instead of writing the sample. Not with `--lang` or `--title` |

**In a content root,** found as for `check`, the command adds the document and leaves the config
alone. A subject that the config lacks, or has no name for in that language, is an error. Its hint
gives the exact line to put under `subjects`.

**Without a content root,** it also writes a `sheetsmith.config.yaml` with the tool version, the
language and the subject. This needs one of two things:

- `--root` with a folder that is new, or has no `documents`, `build` or `sheetsmith.config.yaml`
  yet. Other files in it stay as they are.
- An empty current folder. Hidden entries such as `.git` do not count.

A new root cannot lie inside another content root or in the folder where Sheetsmith is installed.

`documents` and the subject folder must be real folders. `new` refuses symbolic links there, although
`check` and `build` follow a linked `documents`.

Choose a slug that is free across all subjects. Even an [unfinished draft](#unfinished-worksheets-beside-it)
can occupy that name. `new` never replaces a file. If it fails, it removes the files and folders it
had just created.

### Copy a worksheet

```sh
sheetsmith new maths/class-trip-2 --from documents/maths/class-trip/document.yaml
```

`--from` takes the `document.yaml` of a worksheet in this or any other content root. The path is relative to the
current folder. Both projects must use the same Sheetsmith version. The rules above apply to the copy,
and the original is only read. To use a
[finished lesson](../../README.md#adapt-a-finished-lesson), [replace a sample with it](first-lesson.md#copy-the-lesson).
Those lessons name their language and licence and need no image files. For another example from Sheetsmith, add
`lang: en` and `license: MIT` if they are missing, and copy the images it names in `src` too.

- **Copied:** `document.yaml` without any change, and the images its figures name in `src`, at the
  same place in the new folder. Everything else stays behind, such as notes, scripts and PDFs.
- **Subject and language stay the same.** Use the original's subject in `<subject>/<slug>`. A new
  root takes over the language and the subject's names.
- **Not taken over:** the original root's theme, paper size, `header_fields` and licence. The copy
  uses those of its own root, so it can look different.

Keep paths local to the worksheet. In a folder called `drawing`, use `src: figures/lens.svg`.
The longer path `../drawing/figures/lens.svg` can work in the original, but it would still read the
original image after copying to `drawing-2`. The command refuses the copy and suggests the shorter path.

If the worksheet has no `license` of its own and the two roots differ, a `note:` line names the
licence before and after. `new` never writes a licence for you. Before you share the copy, find out
which one is right and add it as `license` to the new `document.yaml`.

Edit the new `document.yaml` to change the title. If the command refuses to copy, nothing is created:

| Code | Correction |
| --- | --- |
| `new/exists` | Choose another slug |
| `config/missing-document` | Fix the draft named in the error or choose another slug |
| `new/from-file` | Name a `documents/<subject>/<slug>/document.yaml` below a `sheetsmith.config.yaml`, without symbolic links |
| `new/from-subject` | Use the subject that the hint names |
| `new/from-language` | The original has no `lang` and your root has another default. [Use a separate root](#copy-into-a-root-in-another-language) |
| `new/from-figure` | Use the local `src` suggested by the error. Keep the image itself in a visible folder without links. If a script draws it, add `source` and `license` to the figure |

Any other error is in the original or in a config, at the place it names. Correct it there first.

#### Copy into a root in another language

A worksheet without `lang` takes its language from its config. If that is English, a German root refuses the
copy, because it would print German labels on English text. If the original is yours, add the line `lang: en`
to it and copy again.

To leave the original alone, copy it to a new root, which takes over the language. Suppose it is in the folder
`english` beside yours:

```text
sheetsmith new physics/spring --root ../my-sheets-en --from ../english/documents/physics/spring/document.yaml
```

You can keep working there. To have the worksheet in your German root instead, add the line `lang: en`
to `../my-sheets-en/documents/physics/spring/document.yaml`, then copy that file:

```text
sheetsmith new physics/spring --from ../my-sheets-en/documents/physics/spring/document.yaml
```

#### A line for editors

Some finished lessons start with `# yaml-language-server: $schema=../../../../../schema/document.v1.json`.
The path tells an editor where the list of allowed fields is. In your folder it usually leads nowhere, and the
editor may report a missing schema. `check` and `build` ignore the line. Delete it, or
[set up the completion](authoring.md#editor-completion) and correct the path. `new --from` copies such a line unchanged.

## Find a worksheet

```sh
sheetsmith list 'museum mathematik'
```

```text
ausflug  Ausflug ins Museum
  Mathematik · year 5 · de · Rechnen im Alltag
  documents/maths/ausflug/document.yaml
1 of 4 worksheets matched "museum mathematik".
```

The last line of each entry is the path for [`new --from`](#copy-a-worksheet), ready to paste into a POSIX
shell from the same folder: in quotes if it has spaces or other special characters, and with `./` in front
of a leading hyphen. Without a query, `list` shows every worksheet. It writes nothing and also works while
`build` or `watch` runs.

A worksheet matches if every word occurs somewhere in its slug, subject, title, topic, unit, tags or
language. Case does not matter, and `linear` finds “Lineare”. A word of one or two letters must stand
alone: `list de` finds the German worksheets. The subject counts in every language of the config, so
`Mathematik` finds English worksheets too. Level and duration are shown but not searched.

**Worksheets with errors** are skipped and named below the results, whatever you search for, as are
folders without a `document.yaml`. The exit status is then 1, but the results above are still good:

```text
documents/maths/sums/document.yaml:14:15 list/invalid-document the worksheet "sums" is not listed, it has errors: schema/wrong-type
  hint: Run sheetsmith check sums with the same --root for the details. They can quote answers.
```

A slug used twice also gives status 1. Both worksheets are listed. No match is status 0.

For tools, `sheetsmith list … --format json` prints:

| Field | Meaning |
| --- | --- |
| `root` | The content root, or `null` if none was found |
| `query` | The words searched for, joined by single spaces. Empty without a query |
| `documents` | The matches, each with `slug`, `subject`, `subject_name`, `title`, `topic`, `unit`, `level`, `lang`, `duration` in minutes, `tags` and `file`. `level` is `"uni"` or `{ from, to, school }`. A value the worksheet does not set is `null` |
| `searched` | How many worksheets were searched |
| `skipped` | The paths that could not be searched |
| `errors` | As in [`check`](#check-content) |
| `notes` | Always empty; there because every command's JSON has it |

Paths are relative to the working directory and never quoted for a shell. The output holds no exercises or answers, unless an author
wrote one into a title, topic, unit or tag. The [design notes](../specs/list.md) give the reasons.

## Check content

```sh
sheetsmith check
sheetsmith check class-trip --format json
```

The folder with your `sheetsmith.config.yaml` is the content root. Without `--root`, Sheetsmith takes the current
folder or the nearest one above it that holds this file. `--root ~/my-sheets` selects a content root from
anywhere else. Without a slug, it checks every document. A slug selects
one document. See [what else can stop it](#unfinished-worksheets-beside-it).

Use `--root .` to choose the current folder. An empty value such as `--root ""` stops the command
with status 2 before it reads or writes a worksheet. Omit the option for automatic root discovery.

Diagnostics use `path:line:col code message`, followed by a `hint:` line.
Look up the code in the [error reference](error-codes.md) for the rule that applies.
If an unknown key looks like a typo of one allowed key, the hint starts with a suggestion.
For `work: { liens: 4 }` it is `Did you mean "lines"?`, followed by all allowed keys. Sheetsmith never changes the file.
`--format json` provides structured diagnostics and names the written IR files.
Exit status is 0 for success, 1 for content or build errors, and 2 for invalid usage.

A successful check writes `build/<slug>/ir.json` under the content root, and prints
the file's path if it checked one document. This is
the parsed document with defaults and numbering, including answers. The
[IR schema](../../schema/ir.v1.json) describes this internal format.
It can change before the web phase.

A failed check normally removes stale IR for the checked documents. If `build/` is a
symbolic link, `check` and `build` report `build/cleanup-skipped` when a content error
prevents them from updating a selected worksheet. Old files, including PDFs with
answers, can remain behind the link. Keep them private. Fix the errors and use only
files named by a successful run. Use a regular `build/` folder for automatic cleanup.

Checks cover schemas, text and math syntax, unique ids, references, figure files
and attribution, and missing solutions. A part needs a solution unless it has a gap or a
`choices`, `truefalse` or `matching` field.
`check` also loads the config's theme and reports fonts that formulas or figures
need but the theme lacks (`render/missing-font`), and tokens that would not print
well (`theme/print-safety`). It never runs Typst.

### Require a complete answer key

```sh
sheetsmith check class-trip --require-key
```

The [key](#variants) leaves out a part that has nothing to list, even if it has a worked solution.
`--require-key` reports each such part as `lint/missing-key-entry`. The sample has an entry for every part. If you
delete the `result` of its part `duration`, the command reports:

```text
documents/maths/class-trip/document.yaml:40:9 lint/missing-key-entry the part 2 a) (id "duration") has no entry in the answer key
```

A part has an entry if it has a `result`, a gap of its own, or a `choices`, `truefalse` or `matching` field.
Its own gaps include those in field labels and in the items after it, up to the next part. A gap
before the first part belongs to the problem and does not count for any part.

Add a `result` with the final answer. For an open task, give the expected points or a sample answer.
Without the option, `check` accepts such parts, and `build` never reports them. The option does not
judge whether an entry is correct or answers the whole part, so still read the printed key.
The exit status is 1 and the usual [cleanup rules](#check-content) apply.
The [design notes](../specs/key-coverage.md) give the reasons.

### Accepted findings

A finding that the theme [accepts](themes.md#print-safety) is a `note:` line in `check`
and `build`, or an entry of `notes` beside `errors` in the JSON, and leaves the exit
status at 0.

### Unfinished worksheets beside it

A folder without a `document.yaml`, or a YAML file outside a worksheet folder, is a
`config/missing-document` error when you check or build the whole content root. If you name another
worksheet, `check`, `build`, `watch` and `handout` go on and only print a note:

```text
note: documents/maths/fit-probe:1:1 config/missing-document the document folder "fit-probe" holds no document.yaml
  hint: Each document is documents/<subject>/<slug>/document.yaml, in a file named exactly document.yaml: …
```

It stays an error if it has the name you asked for, even if another subject has a valid worksheet
with that name. Errors in the config and any slug used twice (`config/duplicate-slug`) always stop
these four commands.

If `document.yaml` goes missing from a selected worksheet folder, `check` removes its earlier
`ir.json`. A build also clears its previous PDFs, PNGs and page report. Sheetsmith uses the
[staged files](../dev/architecture.md#pipeline-and-intermediate-representation) to identify that output.
Old files can remain if those files are missing or damaged, the whole folder is gone before a
new command starts or [`build/` is a symbolic link](#check-content). Treat only the files named
by a successful build as current.

## Build PDFs

```sh
sheetsmith build class-trip
sheetsmith build class-trip --variant write --paper letter
```

`build` checks first, then renders the selected documents. It accepts:

| Option | Effect |
| --- | --- |
| `--root <dir>` | Selects the content root |
| `--variant write\|compact\|solution\|key` | Selects a variant; repeat to select several |
| `--paper a4\|letter` | Overrides the config's paper size |
| `--png` | Also writes every page as a 144 ppi PNG for review |
| `--pdf-standard ua-1\|none` | Enforces PDF/UA-1 through Typst (`ua-1`, the default) or skips it (`none`) |
| `--format text\|json` | Prints lines to read (`text`, the default) or a [report for tools](#machine-readable-build-report) |

Run one `build`, `check` or `handout` at a time in a content root. A second one stops with
`build/busy` and changes nothing; run it again when the first has finished. After a crash,
the next command normally recovers by itself. If it still reports `build/busy`, see
[how to recover](../dev/architecture.md#one-writer-per-content-root).

All four variants build by default, regardless of `publish`. PDFs use
`build/<slug>/<slug><suffix>.pdf`. Set `suffixes` to change the defaults
`''`, `-compact`, `-solution` and `-key`. Names must differ even when case is ignored.
For example, `-Blatt` and `-blatt` would name one file on some systems.

When you change a suffix, the next build of that worksheet removes the previous PDF and
numbered previews for that variant, even if you selected only another variant. This prevents
an old solution from keeping a filename now meant for students. To get the renamed PDF, build
that variant and open the path printed for it.

After upgrading, build all four variants once before changing suffixes. Without a valid
`build/<slug>/suffixes.json`, Sheetsmith cannot identify earlier names. Old files can remain.

If `config/duplicate-suffix` prevents that first build, stop any running watch and keep the
old `build/` folder in a separate private location. It may contain answers under a name you
want for students. Give all four variants distinct suffixes even when lowercased, then
rebuild all four in the content root. Inspect a fresh handout before sharing.

Sheetsmith keeps the shared theme and Typst package in `build/.sheetsmith/`.
For a worksheet named `theme.json`, `theme-assets` or `_packages`, the first check or build
that writes the worksheet after upgrading moves the entire old path into a new
`build/.sheetsmith-legacy-*/` folder. This includes earlier PDFs. Rebuild all four variants
once to get them back in the worksheet folder. Keep the backup private.

If `build/output-names` appears, check permissions and whether a folder is in the way.
Close open PDFs and rebuild all variants.
Use [`handout`](handout.md) to get fresh student copies in a separate folder.

Every PDF is tagged. Equations and figures have alt text; title, problem and content
headings form an outline without skipped levels. By default, Typst holds every PDF
to PDF/UA-1, the standard for accessible PDF, and fails the build on what it finds.
Its checks do not replace a full validator. For that, use
`verapdf --flavour ua1 <pdf>`.

## Rebuild while you edit

```sh
sheetsmith watch class-trip --variant write
```

`watch <slug>` builds one worksheet, then again each time you save its `document.yaml`, a
figure in its folder, the config or a file of its theme:

```text
[14:03:20] Watching class-trip. Ctrl-C stops.
[14:03:20] Building…
build/class-trip/class-trip.pdf (1 page)
Built 1 PDF.
[14:03:22] Waiting for changes…
```

Open the PDF in a viewer that reloads changed files. `watch` opens nothing itself. It takes
`--root`, `--variant`, `--paper` and `--png` as [`build`](#build-pdfs) does, with the same
defaults. One variant is the quickest.

- **After an error,** correct the file and save. A failed variant produces no new PDF.
  If you see [`build/cleanup-skipped`](#check-content), an older PDF can still be there.
  Some viewers need the file opened again after the next successful build.
- **If the worksheet is still a [draft](#unfinished-worksheets-beside-it),** such as a folder
  without a `document.yaml`, `watch` reports `config/missing-document` and builds once the file
  is in place. If an empty folder in another subject has the same name, removing it
  also starts a build.
- **If you move the whole worksheet away,** a running watch that found it earlier can still
  identify and remove its old output. It waits for the worksheet to return.
- **If you save during a build,** another build follows with the latest state.
- **If another command is using `build/`,** `watch` waits and then builds. In the other
  direction, `build`, `check` or `handout` can report `build/busy` while `watch` is
  building. Run it again.
- **To stop,** wait for `Waiting for changes…`, then press Ctrl-C. Ctrl-C during a
  build can interrupt it and leave its PDFs missing. `watch` then says that the latest state
  was not built. Run `build` with the same arguments to get the PDFs. The exit status is 0 in
  both cases. It is 1 if the first build cannot start, for example for a slug with neither a
  worksheet nor a draft.

`watch` does not notice changes to figures outside the worksheet's folder, to files in
linked folders, to other worksheets or to Git commits. Save `document.yaml` again to build with
them. Files whose names start with `.` or end with `~` are ignored. The
[design notes](../specs/watch.md) give the reasons.

The output is still the `build` folder, which holds answers. To share the result, use
[`handout`](#hand-out-student-copies).

## Machine-readable build report

```sh
sheetsmith build class-trip --variant write --png --format json
```

The output is JSON only:

```json
{
  "root": ".",
  "paper": "a4",
  "documents": [
    {
      "slug": "class-trip",
      "subject": "maths",
      "file": "documents/maths/class-trip/document.yaml",
      "variants": [
        {
          "variant": "write",
          "pages": 1,
          "max": null,
          "pdf": "build/class-trip/class-trip.pdf",
          "pngs": ["build/class-trip/class-trip-1.png"]
        }
      ]
    }
  ],
  "errors": [],
  "notes": []
}
```

The report covers this run only. `documents` lists the selected documents, each with every
variant you asked for. Paths are relative to the working directory.

| Field | Meaning |
| --- | --- |
| `pdf` | The PDF this run wrote, or `null` if the variant failed or was not rendered. A file of an earlier build can still lie in the folder |
| `pngs` | The review pages in order. Empty without `--png` or if the variant failed |
| `pages` | The page count, also if the variant then failed. `null` if it was not laid out |
| `max` | Its number in `max_pages`. `null` without one, or if the document failed its check |
| `overflow` | Only there if the variant is [over its page budget](#see-what-does-not-fit) and `--png` shows why: the PNGs of the last allowed and the first extra page, in that order. For review only |
| `errors`, `notes` | As in [`check`](#check-content): `file`, `line`, `column`, `code`, `message` and `hint`. The place is `null` for an error that belongs to no file |

Exit status is 0 only if `errors` is empty. With status 1 the report still lists what was
built. If the command ends before it reads the content, for example with `build/busy`,
`config/not-found` or an unknown slug, `root` and `paper` are `null` and `documents` is empty.
Invalid usage (status 2) prints no JSON, only a message on stderr. So does an unexpected
failure of the tool, such as a full disk, with status 1.

The report itself holds no exercises or answers, but a message can quote a short piece of
the source or an absolute path. The files it names for `solution` and `key` do hold the answers.

## Hand out student copies

```sh
sheetsmith handout class-trip
```

`handout <slug>` builds the student PDFs of one worksheet afresh and puts them, and nothing
else, in a new folder, by default `handout/<slug>/` in the content root. Share that folder,
never `build/`. With `--png` the same build also writes
[private review images](handout.md#review-images), which stay in `build/<slug>/`.
[Hand out student copies](handout.md) has the options, the folder names, the
errors and what to check before you share.

## Read what a PDF holds

Use the folder that the latest successful `handout` printed. The example below is for the first
handout. If the command printed `handout/class-trip_2`, use `handout/class-trip_2/class-trip.pdf`
so you check the new copy.

```sh
sheetsmith inspect handout/class-trip/class-trip.pdf
```

`inspect <file.pdf>` prints the text, reading order, alt texts, metadata, links and attachments of one
local PDF, such as the handout from the example above. Compare them with your answers before you share the
file. `--format json` prints the same report for tools. The command writes nothing and needs no content root.

It does not search for answers. The report of a solution or key contains them, so do not share it.
If the file cannot be read, the command ends with `inspect/unreadable` and status 1.
[Read what is inside the PDF](handout.md#read-what-is-inside-the-pdf) explains each section and its limits.

## Page budgets and the page report

`build` prints each PDF with its page count, such as `class-trip.pdf (1 page)`, and writes
`build/<slug>/pages.json`:

```json
{
  "paper": "letter",
  "variants": {
    "write": { "pages": 2, "max": 1, "built": false },
    "compact": { "pages": 1, "built": true }
  }
}
```

`max` is the variant's number in [`max_pages`](authoring.md#writing-space-and-page-breaks).
A variant with more pages fails with `layout/page-budget` at that number and leaves no
PDF or PNG of its own; the other variants still build. Only the variants of the current build are
checked, on its paper size. A4 and Letter can need different page counts.

The report lists each variant the last build laid out. Earlier PDFs of unselected
variants can remain if their [suffixes](#build-pdfs) stayed the same.
`built` is `true` when the build wrote the variant's PDF, and its PNGs
with `--png`. It is `false` when the variant failed after layout, for example over
budget or with `layout/oversize`. A variant that Typst could not lay out is missing.
A document that fails the check normally loses its earlier report and PDFs.
If [cleanup was skipped](#check-content), use the [current build report](#machine-readable-build-report)
to see which files were written.

### How much is too much

If a variant may have one page and the page count is its only error, the hint of `layout/page-budget`
gives the height to lose, rounded up to 0.1 mm, with or without `--png`:

```text
hint: The content is about 23.4 mm too tall for one page. Make it at least that much shorter in print, …
```

The number holds for this variant, paper size and theme only. Before you use it, note:

- **Steps:** squares and dots shrink by whole cells, writing lines and code rows by whole rows. The hint
  gives both sizes from the theme. Shorter text helps only when a printed line goes.
- **`fill`:** a `fill` field at the end counts at its least height, so shorten what comes before it.
- In a side block or a pair of parts, only the taller column counts.
- **Other variants:** less writing space does not shorten `compact`, `solution` or `key`.

Before taking space away from students, look for a `label` on a line of its own.
If the prompt already says what to write, removing a repeated instruction can save a line.
Keep labels that contain questions or gaps.

The hint has no number if a page break, or content after a `fill` field, starts a new page: then
shortening alone does not help, and it says so. It also stays general with a limit of two or more pages,
where blocks that move whole leave gaps, and with a `break` at the very end.

### See what does not fit

To shorten a worksheet without raising its limit, build it with `--png`. With
`max_pages: { write: 1 }` and two pages, `build class-trip --variant write --png` prints:

```text
class-trip, write: over budget, not built. The last allowed and the first extra page, for review only:
  build/class-trip/overflow/write/page-1.png
  build/class-trip/overflow/write/page-2.png
```

Look for free space at the end of the first page and for what moved to the second. Then
shorten the text or its [writing space](authoring.md#writing-space-and-page-breaks) and build again.

- There are always two pages, however many are over. The PDF/UA-1 check runs only once
  the worksheet fits.
- They appear only if the page budget is the variant's only error. Fix the others first.
- The next `build` or `handout` that gets to the worksheet removes them, whichever variants it builds. One of
  several worksheets that stops early, for example when Typst is killed, can leave those of later ones.
- For `solution` and `key` they show answers. `handout` never copies them.

## Variants

| Variant | Shows |
| --- | --- |
| `write` | Prompts, blank gaps, writing space and its labels, empty boxes to tick, pairs to match |
| `compact` | Prompts, blank gaps, [labels with a gap](authoring.md#writing-space-and-page-breaks), the starter of a code field, empty boxes to tick and pairs to match |
| `solution` | Prompts, solutions and highlighted results; filled gaps, also in labels, crossed boxes, letters of matched pairs |
| `key` | Results, owned gap answers and correct choices, separated by semicolons; true/false answers in order; matched pairs as “1: C, 2: A”; answers of a [table to fill in](authoring.md#tables-to-fill-in) with their row and column |

Each prompt shows the part's [marks](authoring.md#documents-problems-and-parts) when supplied.
The key has one line per owner with something to list. Part lines use labels such
as “1 a)”, or “a)” in an `items` document. A problem's own gaps precede its parts,
labelled “1” or unlabelled for an `items` document. It does not print worked
solutions. No variant prints `answer`, `hints` or `mistakes`.

Each page has a running header (subject and topic) and a footer. The title block
appears once at the start of the document. It shows the kind, subject, optional
unit and title. The solution and key use their variant name. The `header_fields`
fill-in line appears on page 1 of student variants. Footers use theme templates and a revision stamp: the short hash and
date of the latest commit affecting the document folder, with `+` for uncommitted
changes. A folder without history uses `HEAD` with `+`. Outside git, supply
`SHEETSMITH_REVISION` and `SHEETSMITH_DATE`; see [revision handling](../dev/architecture.md#revision-and-reproducibility).

## Layout errors and limits

Prompts stay with their first writing field. For fields taller than 120 mm, only
the first 30 mm must stay with the prompt. Further fields up to 120 mm stay whole;
taller lines, code rows, squares and dots break between rows and taller boxes can
break anywhere. A graph, choices, true/false statements and pairs to match stay whole at any height.
In `compact` and `solution`, choices, statements or pairs right after the prompt stay with it
too; if the two do not fit on one page, the build fails. A part that ends with a `fill` field
stays whole if it fits on a page with the headings before it; see
[writing space](authoring.md#writing-space-and-page-breaks).

In `solution`, a result stays with the last block of its solution when both fit on
one page. If that block is text, only its last paragraph, list or display formula
moves with the result.

Problem headers, headings and given values stay with what follows. So do the short
texts right before it, together up to one sixth of the text area's height; earlier
texts can stay on the page before. Longer text can break between lines.
If they do not fit on one page with the part's prompt and first printed field, they would stand
alone on a page. The build then fails with `layout/oversize` at the part and says how many
millimetres to lose. Shorten the field or the text, or split a long list into two parts.
To keep the introduction on its own page, set `page_break` on the part.
Tables break between rows and repeat their head; captions stay with their table.
Notes, figures with captions, figure rows, side blocks, word banks and code listings stay whole.

Before compilation, layout checks reject oversized indivisible content with
`layout/oversize`: parts, rows, table heads, notes, figures, rows of figures,
side blocks, word banks and code listings. They also catch oversized gaps, decimal numbers wider than their
cells, columns left without room by `widths`, each line of a [code listing](authoring.md#code-listings)
that is too wide, and in work fields a starter line, an
axis label, a grid cell or a word of an option or statement without enough room. Nested failures are reported
once. In text, notes, captions, table cells and word banks, across the page or in a column,
they catch every
[word, formula or inline code wider than its room](authoring.md#words-wider-than-their-column).
This includes the title, eyebrow, problem titles and sources, and the entries in `key`.
A table label and answer joined by an arrow can be too wide together. Shorten either one.
If a part label needs more room, use the [gutter width](themes.md#writing-space) given in the hint.
A [running header](themes.md#header-and-title) or [footer](themes.md#footer) that does not fit fails too.

Typst warnings fail the build as `typst/warning`; missing theme fonts are reported
at their font tokens. A failed variant produces no new PDF.

### Characters the theme cannot print

An emoji or a letter of another script can be missing from the theme's fonts. `check` does not notice, but
`build` fails with `typst/error` and names the character, its code point and the font:

```text
typst/error Typst fails for class-trip, write: the character "🙂" (U+1F642) could not be displayed with the font "Source Sans 3"
```

Search the worksheet for the character and replace it, or [add a font that has it](themes.md#characters-a-font-lacks).
The error has no line number, because the character can also come from a figure, the config or the theme.

- An invisible character is shown by its code point only, such as `\u{200d}` in a joined emoji.
- If an ordinary letter is named, look for a combining mark right after it.
- With `--pdf-standard none`, Typst does not report missing characters, and the PDF can lack them. Use the default
  to find them.

If a hint calls an error a bug in Sheetsmith, report it with a minimal made-up example. Never send your worksheet,
which can hold answers and private details.

See [developer context](../dev/architecture.md) for staging and answer stripping,
and [Testing](../testing.md) for automated coverage and manual checks.
