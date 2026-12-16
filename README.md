# sheetsmith

Teaching sheets from YAML: worksheets, tests, answer keys. Under development.

## Development

Node 22.18 or later, pnpm and [`just`](https://github.com/casey/just). `pnpm install`, then `just verify` (format check,
lint, typecheck, logic tests) or `just check` (the full suite). The plan is in [`docs/specs/core.md`](docs/specs/core.md),
the test layers in [`docs/testing.md`](docs/testing.md).
