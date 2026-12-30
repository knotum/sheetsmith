# Developer context

The [README](../../README.md#development) covers setup. The
[core specification](../specs/core.md) records decisions and future slices. The
[lab amendment](../specs/lab.md) defines the additional work fields, page budgets
and theme inheritance, and explains where they depart from core. [Print details](../specs/print.md) settles the
hairline between problems and the mark of a result with formulas.
[Tables to fill in](../specs/tables.md) covers the table of a part's work and empty cells.
[Canvases](../specs/canvas.md) covers the axes and images that students draw on,
[matching](../specs/matching.md) the pairs that they match,
[word banks](../specs/wordbank.md) the words that they choose from,
and [code listings](../specs/listings.md) the programs that they read.
[Testing](../testing.md) describes the checks. Use the [print review](follow-ups.md) to check a grey copy
and listen to a tagged worksheet. This page describes how the pipeline works.

## Pipeline and intermediate representation

The CLI loads YAML, validates config and document schemas, parses text and math,
and normalises defaults, numbering, references and gap ownership into IR. `check`
writes that IR to `build/<slug>/ir.json`. The normaliser composes each printed form,
such as “Figure 2”, once and stores it as `printed` on the numbered target and on
every reference to it. A part also carries `printed_label`, the “b)” beside its
prompt. Typst prints these fields as they are, so a reference matches its target
in every variant.

For an unknown key, [validate.ts](../../src/schema/validate.ts) suggests a spelling if exactly
one allowed key is a single edit away and fits there. It reads the rules between keys from the
schema's metadata and never changes the input.

`check` also loads the theme and compares its fonts with those the documents need,
as `build` does. For a formula, it repeats Typst's choice of font file, which can
differ [in bold or italic text](../specs/print.md#decisions). It never runs Typst,
so page counts, words that are too wide and [missing characters](../public/commands.md#characters-the-theme-cannot-print)
only show in a build. The `check` command writes in `build/` only. It writes the IR
after a clean check and removes that of the checked documents after an error.

With a slug, discovery problems of other worksheets become notes, so a draft does not
block a finished one. A slug used twice or an error in the config always stops the run.
See [working beside unfinished drafts](../specs/authoring.md#working-beside-unfinished-drafts).
Discovery records the names of real worksheet folders separately from guesses based on
misplaced files. With a missing source, cleanup requires the exact slug and form in the
earlier IR. The full IR identifies the check output. The student IR identifies the build
and survives a failed check. A running [watch](../specs/watch.md) also remembers the name
it discovered, so moving a folder away after a partial build can clear the surviving PDFs.

`build` stages the local Typst package, merged theme and assets in `build/.sheetsmith/`.
Only a real folder with its `.sheetsmith-stage-v1` marker can be reused. Each worksheet keeps its full
and student IR, expanded footer and processed figures in `build/<slug>/`. At the three
[former shared paths](../specs/core.md#build-and-handout-folders), even a matching IR cannot
identify the rest of the folder. The first write sets the old path aside and puts the exact
slug in `.sheetsmith-worksheet-v1` in the fresh folder. Cleanup requires both that marker
and the matching IR form. The package reads staged inputs
only and calls `sheet` to render them.
Each variant is evaluated for layout markers before it is compiled; the same
evaluation counts its pages for `max_pages` and `pages.json`. `max_pages` is not part
of the IR: the document loader hands it to the build beside the IR. See
[the render pipeline](../specs/core.md#render-pipeline) and
[layout diagnostics](../public/commands.md#layout-errors-and-limits).

If a variant with a limit of one page fails only for its page count, a second evaluation
on a very tall page [measures the height to lose](../public/commands.md#how-much-is-too-much).
For any limit, `--png` then also draws [the pages at the limit](../public/commands.md#see-what-does-not-fit)
into `build/<slug>/overflow/`. They are for review and never count as output.

[diagnostics.ts](../../src/render/diagnostics.ts) turns each line that Typst prints into
a diagnostic. A missing glyph or theme font is for the author or theme to fix, and the
hint says so. Any other `typst/error` or `typst/warning` is treated as a bug in Sheetsmith.
A missing glyph has no source position, as Typst gives none.

Before the variants render in parallel, [outputs.ts](../../src/render/outputs.ts) checks
the previous names in `build/<slug>/suffixes.json`. It removes the PDFs and numbered
previews of renamed variants under the build lock. A rename puts the next record in
place before any variant renders, so an interrupted run can still be cleaned up.
The record grants no permission to share a file. The
[JSON report](../public/commands.md#machine-readable-build-report) and `handout` take
their files only from the results of the current run.

The runner uses only the release in [toolchain.json](../../toolchain.json).
`setup` verifies its SHA-256 before extraction and caches it in `.cache/`.
Typst runs without network access and uses packages in `vendor/`.
An [archive](#archives) ships this release, already extracted, with Node and the tool.

`new` takes its starter from [starter.ts](../../src/new/starter.ts) and runs the same
document check on it before [create.ts](../../src/new/create.ts) writes the first file.
With `--from`, [source.ts](../../src/new/source.ts) reads another worksheet and its images instead.
The reasons are in the [authoring specification](../specs/authoring.md).

`list` loads each worksheet as `check` does, but without the theme. It prints
[only the metadata](../specs/list.md) and writes nothing.
`inspect` reads one PDF with [pdf.ts](../../src/pdf.ts), which the render tests share. It loads that
module, and with it `unpdf`, only when it runs.
`<command> --help` is answered in [main.ts](../../src/cli/main.ts) and runs no command.

## Schemas and field reference

`just schema` generates the JSON Schemas in `schema/` and the authors'
[field reference](../public/fields.md) from the zod schemas and their descriptions.
`just schema-check` fails when one is stale. After adding a field, run `just schema`
and read the new lines. [The specification](../specs/field-reference.md) has the reasons
and what a new kind of field needs.

## Student output

`write` and `compact` receive `ir.student.json`. The projection strips solutions,
results, answer specs, hints, mistakes, gap answers, the `correct` of options and
statements and the `match` of [prompts to match](../specs/matching.md) before rendering. Text gaps
keep their widths; formulas with gaps keep only `tex_blank`, containing numbered
slots, plus gap widths. Equation alt text uses this blank LaTeX in student PDFs,
with each slot [replaced by the gap label](../specs/blanks.md), and answer-bearing LaTeX
in solution and key.

An order can give answers away too. The candidates of a matching field and the entries of
a [word bank](../specs/wordbank.md) are sorted by a digest of their own texts while the IR
is built. The pairs, the gap answers and the author's order play no part. For matching, the
author can choose a `seed`.

The document's `params` and free `meta` stay out as well. No template reads them, and a
named value can be the answer to a part. The student schema is closed and rejects both.
They remain in the full IR. If a student variant ever has to print a named value, resolve
it into the text before the projection instead of passing `params` on.

Full IR and teacher PDFs still contain answers. A build directory is not a student
distribution folder; [`handout`](../public/handout.md) creates one from the student PDFs
its own build reports. With `--png`, its [review images](../public/handout.md#review-images)
stay in `build/<slug>/`. Follow the [leak rules](../specs/core.md#rules-of-the-arc) and
[mutation-probe guidance](../../test/AGENTS.md#leak-probe) when changing variant or
gap logic. Keep answer material out of plain strings, metadata and figure alt text.

## One writer per content root

Builds, checks and handouts of one content root share its `build/`, so the CLI commands hold a
lock while they use it: [`lockBuild(root)`](../../src/lock.ts) takes it and returns the
function that releases it. It never waits. While another command holds the lock, it
throws `build/busy`, which `--format json` lists under `errors`. Other content
roots are unaffected, and every path to the same `build/`, such as a symbolic link,
leads to the same lock.

The lock is the folder `build/.sheetsmith-lock`, moved into place in one rename. An empty
file in it names the holder: its process id, a random value and a digest of where that id
is valid. On Linux that is the running kernel and the PID namespace, elsewhere the host.
Releasing removes this file and the folder.

After a crash or a kill, the next command removes the lock itself if it comes from the
same place and no process has the id. In every other case it changes nothing and reports
`build/busy`: the holder ran in another container or sandbox, or before a restart, its id
belongs to a new process, or the folder holds something else. To recover then, make sure
that no Sheetsmith command uses the content root, on any machine or in any container, and
delete `build/.sheetsmith-lock`. A kill at the wrong moment can also leave an unused
`build/.sheetsmith-lock-*` folder. It blocks nothing and can be deleted the same way.

`buildContent` and `checkContent` do not take the lock, so direct callers keep their
behaviour and a command can hold it for longer than one build. A command that copies
its output, as `handout` does, holds it from before staging until the last copy:

```ts
const root = findRoot(cwd, options.root);
const release = lockBuild(root);
try {
  const report = await buildContent({ cwd, root, variants, png: false });
  // With any report.diagnostics, outputs may be missing. Otherwise copy the files of report.outputs here.
} finally {
  release();
}
```

The lock is not reentrant: call `buildContent` inside it, not the CLI's `build`.
[`watch`](../specs/watch.md) runs the text mode of `build` for each round, holds no lock in
between and tries again after `build/busy`. `new` and `list` do not use `build/` and take
no lock.

Two limits remain. If only the CLI process is killed, a Typst process it started can
run on for a moment without the lock. The lock also relies on the file system to rename
folders atomically.

## Themes and packages

A theme directory contains `tokens.json`, `fonts/` and `assets/`. Every colour,
font, size and spacing value comes from tokens. A theme may
[extend another](../public/themes.md#what-a-theme-inherits): [load.ts](../../src/theme/load.ts)
checks each file, merges the chain into complete tokens for `theme.json` and keeps the
place of every token in the file that set it. [print.ts](../../src/theme/print.ts) then
checks the merged tokens for print safety.
The built-in [default theme](../../themes/default/) uses Source Sans 3, Source Code
Pro and Libertinus Math 7.051 under SIL Open Font License 1.1, with licences beside
the fonts. The synthetic `_test` theme changes colours and uses Source Code Pro
for body text; it extends `default` and has no fonts of its own.
Typst sees only the fonts of the theme chain, nearest first, and missing families fail the build.

Footer templates support `{page}`, `{pages}`, `{title}`, `{topic}`, `{subject}`,
`{license}`, `{authors}`, `{source}`, `{variant}` and `{t.<key>}` locale strings. Unknown
placeholders fail the build. Figure copies substitute theme values for
[SVG sentinels](../public/figures.md#svg-styling).

LaTeX is rendered by mitex 0.2.8, vendored with its Apache-2.0 licence in
[vendor/preview/mitex/0.2.8/](../../vendor/preview/mitex/0.2.8/). Formulas use
`font.math`; display math is centred in its column. Documents containing formulas
fail before Typst runs if mitex is missing (`render/missing-package`, at the first
formula) or if the theme lacks its math font with an OpenType MATH table
(`render/missing-font`, at the token). Documents without formulas need neither.

## Math support list

An author writes `$a \Cup b$`. KaTeX accepts it, but the default math font has no
such symbol, so the build would fail inside Typst without naming a line. The lint
refuses it at `\Cup` instead, because
[support.json](../../src/math/support.json) does not list it as printing. The lint
passes only what is listed there.

After updating KaTeX, mitex, Typst or the default math font, probe again
and review the changed results:

```sh
just math-support
git diff src/math/support.json
```

The run needs `pnpm sheetsmith setup` and no network. `just verify` compares the recorded
versions of KaTeX, mitex and Typst and the SHA-256 of the font file with what is in use.

The [probe](../../src/math/probe/run.ts) reads every command, environment and delimiter from
the installed KaTeX and gives each one arguments that fit. A name counts as printing when:

- KaTeX strict accepts the formula.
- The pinned Typst prints it as PDF/UA-1 with the default theme, without an error,
  a warning or a missing glyph.
- The page holds the same characters as KaTeX's rendering, with letters in the same style.
  Differences between look-alikes were reviewed by hand and are listed in
  [compare.ts](../../src/math/probe/compare.ts).
- The page changes when the command is left out, if KaTeX's rendering does.
  mitex drops `\hline` without a message, for example.
- A longer argument prints too, and a brace or an arrow over it grows with it.

A delimiter such as `\lfloor` is probed after every sizing command (`\bigl`), `\left`,
`\middle` and `\right`, and has to grow there.

Lines are not characters, so the probe also stops when two commands print alike that KaTeX
tells apart, as `\cancel` and `\xcancel` do. Look at both on the page, then add them to
`ALIKE` or the wrong one to `MISPRINTS` in `compare.ts`.

"Prints" does not mean "looks as in KaTeX". The probe does not compare positions, spacing or
the length of an arrow under its label, and it does not try combinations of commands. Look at
a new command on a review PNG before relying on it.

The list holds for the default theme's math font. A theme whose font lacks one of its symbols
still fails the build as `typst/error`, and one whose font has more symbols cannot use them.
Characters typed directly, such as `⋓`, are not probed.

If KaTeX refuses the arguments the probe chose, the probe stops and names the command.
Add a formula for it in [formulas.ts](../../src/math/probe/formulas.ts).

Argument rules stay by hand in [mitex.ts](../../src/math/mitex.ts), since a list of
names cannot express them: the length of `\hspace`, the letters of `\mathscr` and the
columns of `array`. The lint also requires a row break for a single row of several cells in an array.
The probe cannot detect this change in position. For the other rules it prints examples and stops when
one no longer holds. The brackets that close `\left\lfloor` are a list in
[support.ts](../../src/math/support.ts), held to the renderer the same way.

`math/text` and `math/style` are also written by hand. They follow from the
[text grammar](../specs/core.md#decisions) and the
[rules of the arc](../specs/core.md#rules-of-the-arc), not from what mitex can print.

## Locales

[English](../../locales/en.yaml) and [German](../../locales/de.yaml) provide fixed
labels and decimal separators. Region tags fall back to their language (`de-CH`
and `de-AT` use `de`), while Typst receives the region for typesetting. Unsupported
languages fail at `lang`. Every new locale key must be added to all locales.

`\num{2.50}` uses the locale separator; decimal table columns align on `.` or `,`
as written. Quotes are preserved as typed, so German fixtures use „…“.
The locale's `part` template, such as `"{label})"`, sets part labels: “a)” beside the
prompt, and “1 b)” in the key and in references (“b)” in an `items` document).

## Revision and reproducibility

The revision stamp comes from the last commit touching the document folder, with
a dirty marker when needed. Outside git, `SHEETSMITH_REVISION` and
`SHEETSMITH_DATE` supply the stamp. Set both, with a date in `YYYY-MM-DD` form,
or neither for no stamp; [revision.ts](../../src/render/revision.ts) defines
validation and fallback behaviour. PDF creation dates use the stamp date,
or 1970-01-01 without one, rather than the current clock. Identical inputs produce
identical PDF bytes; the render suite checks this.

## Archives

An archive is the tool with its own Node and Typst, for a computer where nothing is set up.
[install.sh](../../install.sh) installs it, updates it and removes it, as the
[installation spec](../specs/install.md) says. It names one version in its marked `version=` line, which
[moves with a release](releasing.md#keep-a-version-in-step), and downloads that release's archive.
The archive contains that installer too. [`update`](../specs/install.md#rules) runs the local installer after
checking its checksum. Only the version number comes from the newest release's script.

There is no release yet, so try the script with an archive from this checkout. **The script changes the shell profile
of the `HOME` it runs with, and puts a copy there. Never try it with your own.** Give it a new home folder below
`build/`, with `XDG_DATA_HOME` empty, as shown. To build the archive for Linux x64, test it and install it, run from
the checkout:

```sh
just bundle linux-x64
just bundle-test build/archives/sheetsmith-*-linux-x64.tar.gz
mkdir build/home
HOME="$PWD/build/home" XDG_DATA_HOME= sh install.sh --from build/archives --no-modify-path
build/home/.local/bin/sheetsmith setup
```

`--from` takes the archive of the script's version and `SHA256SUMS` from that folder and downloads nothing. The last
command reports a complete copy and downloads nothing either. `--no-modify-path` leaves the profile alone. Without it,
zsh users keep `ZDOTDIR` empty too, as the script would otherwise write to the profile there. Delete `build/home`
afterwards, as it takes up to 240 MB. If `build/archives/` also holds an archive of another version, write the file
name in the second command in full. For another system, use its [name](../specs/install.md#decisions).

Any system can build all four archives with `just bundle all`, but only a matching one can run the copy.
The [bundle workflow](../../.github/workflows/bundle.yml) does both on a pull request that touches
what goes into an archive, `install.sh` or a guide whose [commands are tested](../testing.md#layers). It also checks the
shell scripts with ShellCheck.

[contents.ts](../../src/bundle/contents.ts) decides what goes in and [run.ts](../../src/bundle/run.ts)
writes the archive and `SHA256SUMS`. This code is not shipped. [launcher.sh](../../src/bundle/launcher.sh)
becomes `bin/sheetsmith`. A new file below a folder that `files` in `package.json` names is shipped,
so exclude a generator or test helper there. A new runtime package needs a licence file and has to be the
same on every system, or the build stops. Name its licence in [E-15](../specs/core.md#decisions).

An installed copy runs the same source as a checkout. [installed.ts](../../src/installed.ts) tells them
apart by the list `files.sha256` at the top of the copy. For project commands, [dispatch.ts](../../src/cli/dispatch.ts)
reads the pin before the command validates its arguments. Another installed version starts through its own
launcher in the same process, so `watch` still receives signals. A failure goes through the command's own
reporter, including for JSON. The [rules](../specs/install.md#rules) describe the installation layout.
To move the Node it ships, see [the releasing guide](releasing.md#move-the-pinned-node).

## Current limits

The [CLI commands](../specs/core.md#cli) support only `worksheet` documents.
Theme functions and publishing remain planned work. Layout
checks find words and formulas wider than their room in the body's text, captions included, and
lines of code listings that are too wide. The footer has its own check. On each page the template
measures up to four column arrangements. If none fits, the layout report records the page number
and `footerDiagnostics` reports the first affected page of that variant. The width checks skip
the title block, problem headers, the running header and, in the body of `key`, everything but
the results ([print details](../specs/print.md#limits)).
A problem's title and source are measured only to place them. They wrap between words, and a long
source goes below the title instead of running into it. A single word wider than the text area still
runs over the margin without an error. A title and source taller than a page continue on the next one,
or fail as `layout/oversize` before a part without a `page_break`.
PDF/UA-1 validation with veraPDF and visual review are manual checks; see
[test coverage](../testing.md#test-contract).
