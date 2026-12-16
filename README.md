# sheetsmith

Teaching sheets from YAML: worksheets, tests, answer keys. Under development.

## Development

Node 22.18 or later, pnpm, `tar` with xz support and [`just`](https://github.com/casey/just). `pnpm install`, then
`pnpm sheetsmith setup` once: it downloads the Typst release pinned in [`toolchain.json`](toolchain.json), checks its
SHA-256 and caches it in `.cache/`; a second run uses the cache. Sheetsmith never runs a Typst from the `PATH`. Then
`just verify` (format check, lint, typecheck, logic tests) or `just check` (the full suite). The plan is in
[`docs/specs/core.md`](docs/specs/core.md), the test layers in [`docs/testing.md`](docs/testing.md).
