# Sheetsmith

Write a worksheet once in YAML. Sheetsmith generates two student PDFs, a worked
solution and a short answer key.

| You want to | Start with |
| --- | --- |
| Try it on your computer | [Quickstart](#quickstart), then [your first worksheet](docs/user/index.md) |
| Give a brief to an AI agent | [Copy the brief](docs/user/agent-guide.md#copy-this-brief) and paste it into your agent |
| Adapt last year's lesson | [Copy it under a new name](docs/user/first-lesson.md#base-the-next-lesson-on-this-one) |
| Start from a finished lesson | [Pick one of five](#adapt-a-finished-lesson) |

**Status.** This is the experimental branch `sheetsmith-lab`, not a release. The maintainer has not accepted
or signed off its [additions](docs/specs/lab.md#second-lab-run). It makes worksheets only and cannot publish them.

## Quickstart

On macOS or Linux (x64 or ARM64), use Node 22.18 or later in the Node 22 series,
the pnpm version pinned in [package.json](package.json), and `tar` with xz support.
Run from the root of a repository checkout:

```sh
pnpm install
pnpm sheetsmith setup
pnpm sheetsmith build pendulum --root fixtures/content
```

`setup` downloads and verifies the Typst release pinned in
[toolchain.json](toolchain.json), then caches it in `.cache/`. Sheetsmith never uses
a Typst executable from `PATH`. Subsequent builds use the cache and vendored packages.

The [pendulum fixture](fixtures/content/documents/physics/pendulum/document.yaml)
produces four files in `fixtures/content/build/pendulum/`:

| Variant | File | Contents |
| --- | --- | --- |
| `write` | `pendulum.pdf` | Prompts and writing space; gaps left blank |
| `compact` | `pendulum-compact.pdf` | Prompts without writing space; gaps left blank |
| `solution` | `pendulum-solution.pdf` | Prompts, worked solutions, results and filled gaps |
| `key` | `pendulum-key.pdf` | Results and gap answers, grouped by problem or part |

To build only the student copies:

```sh
pnpm sheetsmith build pendulum --root fixtures/content --variant write --variant compact
```

Never share the build directory. It contains answers in `ir.json`, even when you build
only student copies. [Create a handout](docs/user/handout.md) instead, a new folder with
student PDFs only:

```sh
pnpm sheetsmith handout pendulum --root fixtures/content
```

## Adapt a finished lesson

These five German lessons are synthetic. Each has worked solutions and a complete key. The last column
suggests a first edit and points out what else uses the same information. Other examples in
[`fixtures/content`](fixtures/content) also test layout or diagnostics and can have
[missing key entries](docs/user/commands.md#require-a-complete-answer-key).

| Lesson | For | Shows | Change first |
| --- | --- | --- | --- |
| [`brueche-addieren`](fixtures/content/documents/maths/brueche-addieren/document.yaml) | Maths, year 6, 20 min | A rule box, squared space, a mistake to find | The word problem d), `wanderung` |
| [`lineare-funktionen`](fixtures/content/documents/maths/lineare-funktionen/document.yaml) | Maths, years 8-9, 45 min | A table to fill in, printed graphs, axes to draw in | The two rental times in 2 b), `behauptung`. Tariffs A and B are used in problems 1 and 3 |
| [`widerstand`](fixtures/content/documents/physics/widerstand/document.yaml) | Physics, years 8-9, 45 min | Measurements, units, a graph beside its questions | Resistance and current in problem 3, `weiterueben` |
| [`tenses`](fixtures/content/documents/english/tenses/document.yaml) | English, years 7-8, 15 min | Gaps with a word bank | The sentence in a), `beach`. If its verb changes, change the word bank too |
| [`schleifen`](fixtures/content/documents/computing/schleifen/document.yaml) | Computing, years 9-10, 25 min | A program listing, a trace table, rows for code | Task c), `change`. All tasks use the program above them |

Always change an exercise's prompt, solution and result together. Sheetsmith does not check the answers.

This is the whole path for the fractions lesson. Your copy goes to `my-sheets` beside the checkout.

```sh
pnpm sheetsmith list 'mathematik brüche' --root fixtures/content
pnpm sheetsmith new maths/brueche-addieren --root ../my-sheets --from fixtures/content/documents/maths/brueche-addieren/document.yaml
```

`list` prints the path that `new --from` needs. Edit
`../my-sheets/documents/maths/brueche-addieren/document.yaml`, then check and build your copy.

```sh
pnpm sheetsmith check brueche-addieren --root ../my-sheets --require-key
pnpm sheetsmith build brueche-addieren --root ../my-sheets --png
```

Look at every page in `../my-sheets/build/brueche-addieren/`. When they are right, create the student folder
and read the text inside its PDF.

```sh
pnpm sheetsmith handout brueche-addieren --root ../my-sheets --png
pnpm inspect:pdf ../my-sheets/handout/brueche-addieren/brueche-addieren.pdf
```

The [review images](docs/user/handout.md#review-images) stay in `build/brueche-addieren/`.
A later handout gets its own folder, such as `brueche-addieren_2`. Inspect and share the one the command names.

| Keep private | Give to students |
| --- | --- |
| `documents/` and `build/`, which hold the answers | The new folder in `handout/`, after you have read its pages and the report |

[Prepare your first lesson](docs/user/first-lesson.md) explains each step. Two smaller samples show single
fields. [`plot`](fixtures/content/documents/maths/plot/document.yaml) has writing areas and a graph, and
[`quick-check`](fixtures/content/documents/maths/quick-check/document.yaml) has boxes to tick.

## Write your own worksheet

In the [pendulum worksheet](fixtures/content/documents/physics/pendulum/document.yaml),
the introduction and first question look like this:

```yaml
items:
  - text: |
      A small weight hangs on a light string and swings back and forth. One full swing is there and back.

      For small swings on Earth, the time of one full swing in seconds is about twice the square root of the
      string length in metres.
  - part:
      id: period
      prompt: |
        The string is 1.0 m long. Estimate the time of one full swing.
      work: { lines: 3 }
      solution: |
        The square root of 1.0 is 1.0, and twice 1.0 is 2.0. One full swing takes about 2.0 s.
      result: about 2.0 s
```

The introduction gives students the rule they need. They get three lines to write on in `pendulum.pdf`.
The worked `solution` appears in `pendulum-solution.pdf`, and the short `result` there and in
`pendulum-key.pdf`. Choose your next step:

- [Build your first worksheet](docs/user/index.md) in a separate folder.
- [Rebuild after every save](docs/user/commands.md#rebuild-while-you-edit) while you edit.
- [Look up a key](docs/user/fields.md) in the field reference.

## Documentation

- [Authoring](docs/user/authoring.md): documents, tables, notes and references.
- [Text, math and gaps](docs/user/text-math.md): supported syntax and answer handling.
- [Figures](docs/user/figures.md): images, figure rows and theme styling.
- [Themes](docs/user/themes.md): your own colours, fonts and grid, and print safety.
- [Commands and output](docs/user/commands.md): options, diagnostics and PDF behaviour.
- [Handouts](docs/user/handout.md): student PDFs to share, and what to check first.
- [Developer context](docs/dev/architecture.md): rendering, themes, locales and limitations.
- [Core specification](docs/specs/core.md): design decisions and planned slices.
- [Lab amendment](docs/specs/lab.md): status and decisions of this experimental branch.
- [Tutoring report](docs/tutoring-report.md) with the second run's sample lessons, print checks and remaining limits.
- [First lab report](docs/lab-report.md) with the earlier decisions and review results.

## Development

After the quickstart setup, install `just` and use:

```sh
just verify
just check
```

`verify` checks formatting, lint, types, generated schemas, fixture content and
logic tests. `check` also runs render tests with the pinned Typst. For focused
runs and coverage, see [Testing](docs/testing.md#commands). The code uses strict
TypeScript and ESM and runs directly from source; there is no compilation step.
Read [AGENTS.md](AGENTS.md) before making changes. For documentation changes,
see the [writing guide](docs/dev/writing.md).

Code is [MIT licensed](LICENSE). Font and vendored package licences live beside
their files; see [themes and packages](docs/dev/architecture.md#themes-and-packages).
