set shell := ["bash", "-cu"]

# Agent loop, before every push: format, lint, typecheck, generated files, the fixture content and the logic tests.
verify: static-checks test

# The full suite: `verify` plus the render tests with the pinned Typst.
check: verify test-render

static-checks: format-check lint typecheck schema-check error-codes-check math-support-check content-check

lint:
    pnpm lint

typecheck:
    pnpm typecheck

# The JSON Schemas in schema/ and docs/public/fields.md are generated from the zod schemas: `just schema` writes them, `schema-check` compares.
schema:
    pnpm schema

schema-check:
    pnpm schema:check

# docs/public/error-codes.md is generated from src/error-codes.ts: `just error-codes` writes it, `error-codes-check` compares.
error-codes:
    pnpm error-codes

error-codes-check:
    pnpm error-codes:check

# What the formula lint allows (src/math/support.json) is probed with the pinned Typst: `just math-support` probes every
# command KaTeX defines and writes it (two to three minutes), `math-support-check` only compares the versions and the math font.
math-support:
    pnpm math-support

math-support-check:
    pnpm math-support:check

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

# Private comparison of every fixture and variant under both themes, including over-budget pages.
review-pages paper="a4":
    node test/review-pages.ts {{quote(paper)}}

# The archive that install.sh installs, for one system (this one by default) or `all` four, in build/archives/. Downloads
# the pinned Node and Typst into .cache/ on first use.
bundle system="":
    node src/bundle/run.ts {{quote(system)}}

# Unpacks a finished archive below build/, runs it and installs it with install.sh into home folders there.
# Outside `just check`, as it needs the Node download.
bundle-test archive:
    SHEETSMITH_ARCHIVE={{quote(archive)}} pnpm vitest run --project archive

# Builds the archive for this system and tests it: on a Mac before each release, as the release workflow tests on Linux only.
bundle-check: bundle
    just bundle-test "build/archives/sheetsmith-$(node -p 'require("./package.json").version + "-" + process.platform + "-" + process.arch').tar.gz"
