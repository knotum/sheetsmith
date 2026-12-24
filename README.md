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

Share only the student PDFs. The build directory also contains answers in `ir.json`,
even when you build only student copies.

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
appears in `pendulum-solution.pdf`. [Build your first worksheet](docs/public/index.md)
in a separate folder.

## Documentation

- [Authoring](docs/public/authoring.md): documents, tables, notes and references.
- [Text, math and gaps](docs/public/text-math.md): supported syntax and answer handling.
- [Figures](docs/public/figures.md): images, figure rows and theme styling.
- [Commands and output](docs/public/commands.md): options, diagnostics and PDF behaviour.
- [Developer context](docs/dev/architecture.md): rendering, themes, locales and limitations.
- [Core specification](docs/specs/core.md): design decisions and planned slices.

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
see the [writing guide](docs/dev/writing.md). The maintainer releases a version
by merging the release pull request; see [Releasing](docs/dev/releasing.md).

Code is [MIT licensed](LICENSE). Font and vendored package licences live beside
their files; see [themes and packages](docs/dev/architecture.md#themes-and-packages).
