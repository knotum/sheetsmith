# Sheetsmith

Write a worksheet once in YAML. Sheetsmith generates two student PDFs, a worked
solution and a short answer key. Only worksheets are supported during development.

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

Two German samples show the fields added by the experimental
[lab amendment](docs/specs/lab.md), which is not accepted or signed off:

```sh
pnpm sheetsmith build plot --root fixtures/content
pnpm sheetsmith build quick-check --root fixtures/content
```

[`plot`](fixtures/content/documents/maths/plot/document.yaml) has ruled areas, a graph,
code rows and a `fill` field;
[`quick-check`](fixtures/content/documents/maths/quick-check/document.yaml) has choices
and true/false statements. Open the PDFs in `fixtures/content/build/plot/` and
`fixtures/content/build/quick-check/`.

## Write your own worksheet

In the [pendulum worksheet](fixtures/content/documents/physics/pendulum/document.yaml),
one question looks like this:

```yaml
- part:
    id: period
    prompt: |
      The string is 1.0 m long. Estimate the time of one full swing.
    work: { lines: 3 }
    solution: |
      One full swing takes about 2.0 s.
```

The student gets three lines to write on in `pendulum.pdf`. The worked answer
appears in `pendulum-solution.pdf`. Choose your next step:

- **Create:** [build your first worksheet](docs/user/index.md) in a separate folder.
- **Preview:** [rebuild after every save](docs/user/commands.md#rebuild-while-you-edit).
- **Work with an AI agent:** [copy a brief and follow the steps](docs/user/agent-guide.md).
- **See a real case:** [a first lesson in German](docs/user/first-lesson.md).
- **Look up a key:** [field reference](docs/user/fields.md).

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
  The [lab report](docs/lab-report.md) has a two-minute review, evidence and next steps.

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
