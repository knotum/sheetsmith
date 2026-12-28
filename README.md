# Sheetsmith

Write a worksheet once in YAML. Sheetsmith generates two student PDFs, a worked
solution and a short answer key.

| You want to | Start with |
| --- | --- |
| Try it on your computer | [Quickstart](#quickstart), or [every step from an empty terminal](docs/public/index.md) |
| Give a brief to an AI agent | [Copy the brief](docs/public/agent-guide.md#copy-this-brief) and paste it into your agent |
| Adapt last year's lesson | [Copy it under a new name](docs/public/first-lesson.md#base-the-next-lesson-on-this-one) |
| Start from a finished lesson | [Pick one of five](#adapt-a-finished-lesson) |
| Change Sheetsmith itself | [Set up a checkout](#development) |

## Quickstart

On a [supported Mac or Linux computer](docs/public/install.md#what-your-computer-needs), paste this line into a
terminal. It installs Sheetsmith for your account without administrator rights, starting with release 0.1.0.

```sh
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh
```

[Install, update and remove](docs/public/install.md) has the system versions and says what the line changes on
your computer. Open a new terminal if the last lines say so. Then create a sample worksheet and build it:

```sh
mkdir my-sheets
cd my-sheets
sheetsmith new maths/class-trip --lang en
sheetsmith build class-trip
```

This writes four files to `build/class-trip/`:

| Variant | File | Contents |
| --- | --- | --- |
| `write` | `class-trip.pdf` | Prompts and writing space; gaps left blank |
| `compact` | `class-trip-compact.pdf` | Prompts without writing space; gaps left blank |
| `solution` | `class-trip-solution.pdf` | Prompts, worked solutions, results and filled gaps |
| `key` | `class-trip-key.pdf` | Results and gap answers, grouped by problem or part |

Never share the `build` folder. It contains answers, even when you build only student copies.
[Create a handout](docs/public/handout.md) instead, a new folder with student PDFs only:

```sh
sheetsmith handout class-trip
```

Before you share it, read its pages and [the text inside the PDF](docs/public/handout.md#read-what-is-inside-the-pdf).
Next, [make the worksheet your own](docs/public/index.md#change-an-exercise).

## Adapt a finished lesson

These five German lessons are synthetic. Each has worked solutions and a complete key. The last column
suggests a first edit and points out what else uses the same information. Other examples in
[`fixtures/content`](fixtures/content) also test layout or diagnostics and can have
[missing key entries](docs/public/commands.md#require-a-complete-answer-key).

| Lesson | For | Shows | Change first |
| --- | --- | --- | --- |
| [`maths/brueche-addieren`](fixtures/content/documents/maths/brueche-addieren/document.yaml) | Maths, year 6, 20 min | A rule box, squared space, a mistake to find | The word problem d), `wanderung` |
| [`maths/lineare-funktionen`](fixtures/content/documents/maths/lineare-funktionen/document.yaml) | Maths, years 8-9, 45 min | A table to fill in, printed graphs, axes to draw in | The two rental times in 2 b), `behauptung`. Tariffs A and B are used in problems 1 and 3 |
| [`physics/widerstand`](fixtures/content/documents/physics/widerstand/document.yaml) | Physics, years 8-9, 45 min | Measurements, units, a graph beside its questions | Resistance and current in problem 3, `weiterueben` |
| [`english/tenses`](fixtures/content/documents/english/tenses/document.yaml) | English, years 7-8, 15 min | Gaps with a word bank | The sentence in a), `beach`. If its verb changes, change the word bank too |
| [`computing/schleifen`](fixtures/content/documents/computing/schleifen/document.yaml) | Computing, years 9-10, 25 min | A program listing, a trace table, rows for code | Task c), `change`. All tasks use the program above them |

Always change an exercise's prompt, solution and result together. Sheetsmith does not check the answers.

This is the whole path for the fractions lesson, in your folder `my-sheets`. The installation does not hold the
lessons, so you copy the text from here.

```sh
sheetsmith new maths/brueche-addieren --lang de
```

Open the lesson from the table and copy its whole text. In your folder, open
`documents/maths/brueche-addieren/document.yaml` and replace everything in it with that text. If the first line is
`# yaml-language-server: …`, [delete that line](docs/public/commands.md#a-line-for-editors). Make your change, then
check and build the lesson.

```sh
sheetsmith check brueche-addieren --require-key
sheetsmith build brueche-addieren --png
```

Look at every page in `build/brueche-addieren/`. When they are right, create the student folder
and read the text inside its PDF.

```sh
sheetsmith handout brueche-addieren --png
sheetsmith inspect handout/brueche-addieren/brueche-addieren.pdf
```

The [review images](docs/public/handout.md#review-images) stay in `build/brueche-addieren/`.
A later handout gets its own folder, such as `brueche-addieren_2`. Inspect and share the one the command names.

| Keep private | Give to students |
| --- | --- |
| `documents/` and `build/`, which hold the answers | The new folder in `handout/`, after you have read its pages and the report |

[Prepare your first lesson](docs/public/first-lesson.md) explains each step. Two smaller samples show single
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

The introduction gives students the rule they need. They get three lines to write on in the `write` copy.
The worked `solution` appears in the `solution` PDF, and the short `result` there and in the `key`.
Choose your next step:

- [Build your first worksheet](docs/public/index.md) step by step.
- [Rebuild after every save](docs/public/commands.md#rebuild-while-you-edit) while you edit.
- [Look up a key](docs/public/fields.md) in the field reference.
- [Look up an error code](docs/public/error-codes.md) and find the rule behind it.

## Documentation

- [Install, update and remove](docs/public/install.md): system versions, options and what stays.
- [Authoring](docs/public/authoring.md): documents, tables, notes and references.
- [Text, math and gaps](docs/public/text-math.md): supported syntax and answer handling.
- [Figures](docs/public/figures.md): images, figure rows and theme styling.
- [Themes](docs/public/themes.md): your own colours, fonts and grid, and print safety.
- [Commands and output](docs/public/commands.md): options, diagnostics and PDF behaviour.
- [Handouts](docs/public/handout.md): student PDFs to share, and what to check first.
- [Developer context](docs/dev/architecture.md): rendering, themes, locales and limitations.
- [Installation](docs/specs/install.md): decisions behind the archives and `install.sh`.
- [Core specification](docs/specs/core.md): design decisions and planned slices.
- [Worksheet and print decisions](docs/specs/lab.md) behind the classroom examples.
- [Tutoring report](docs/tutoring-report.md) with the second run's sample lessons, print checks and remaining limits.
- [First lab report](docs/lab-report.md) with the earlier decisions and review results.

## Development

You need a checkout only to change Sheetsmith itself. On macOS or Linux (x64 or ARM64), use Node 26.15.1 or later in
the Node 26 LTS series, the pnpm version pinned in [package.json](package.json), and `tar` with xz support.
Use these versions to repeat the examples from the [first lab report](docs/lab-report.md) in this checkout.
Run from the root of the checkout:

```sh
pnpm install
pnpm sheetsmith setup
pnpm sheetsmith build pendulum --root fixtures/content
```

`setup` downloads and verifies the Typst release pinned in
[toolchain.json](toolchain.json), then caches it in `.cache/`. Sheetsmith never uses
a Typst executable from `PATH`. Subsequent builds use the cache and vendored packages.
The build writes the four PDFs of the [pendulum fixture](fixtures/content/documents/physics/pendulum/document.yaml) to
`fixtures/content/build/pendulum/`. To build only the student copies:

```sh
pnpm sheetsmith build pendulum --root fixtures/content --variant write --variant compact
```

The guides say `sheetsmith`. In a checkout, write `pnpm sheetsmith`, from its root, and name the worksheet folder with
`--root`. For JSON without pnpm's own lines, use `pnpm --silent sheetsmith`. To keep worksheets of your own, use a
folder beside the checkout. Inside it, `new` accepts only a folder below the ignored `build/`, such as `build/lab`.
You can search the fixtures and copy one without going through GitHub:

```sh
pnpm sheetsmith list 'mathematik brüche' --root fixtures/content
pnpm sheetsmith new maths/brueche-addieren --root ../my-sheets --from fixtures/content/documents/maths/brueche-addieren/document.yaml
```

`list` prints the path that `new --from` needs. Development commits can share a version, so also record the commit
(`git rev-parse HEAD`) if you need to rebuild a page exactly.

Before you change code, install `just` and use:

```sh
just verify
just check
```

`verify` checks formatting, lint, types, generated files, fixture content and
logic tests. `check` also runs render tests with the pinned Typst. For focused
runs and coverage, see [Testing](docs/testing.md#commands). The code uses strict
TypeScript and ESM and runs directly from source; there is no compilation step.
Read [AGENTS.md](AGENTS.md) before making changes. For documentation changes,
see the [writing guide](docs/dev/writing.md). The maintainer controls [releases](docs/dev/releasing.md).

Code is [MIT licensed](LICENSE). Font and vendored package licences live beside
their files; see [themes and packages](docs/dev/architecture.md#themes-and-packages).
