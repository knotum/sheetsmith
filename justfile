set shell := ["bash", "-cu"]

# Agent loop, before every push: format, lint, typecheck, generated schemas, the fixture content and the logic tests.
verify: static-checks test

# The full suite: `verify` plus the render tests with the pinned Typst.
check: verify test-render

static-checks: format-check lint typecheck schema-check content-check

lint:
    pnpm lint

typecheck:
    pnpm typecheck

# The JSON Schemas in schema/ and docs/public/fields.md are generated from the zod schemas: `just schema` writes them, `schema-check` compares.
schema:
    pnpm schema

schema-check:
    pnpm schema:check

# The fixture content repository checks clean: no lint rule flags valid content.
content-check:
    pnpm sheetsmith check --root fixtures/content

format:
    pnpm format

format-check:
    pnpm format:check

# Logic tests (Vitest, no Typst).
test:
    pnpm test

# Render tests (Vitest with the pinned Typst).
test-render:
    pnpm test:render
