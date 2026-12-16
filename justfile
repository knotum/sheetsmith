set shell := ["bash", "-cu"]

# Agent loop, before every push: lint, format, typecheck and the logic tests.
verify: static-checks test

# The full suite: `verify` plus the render tests with the pinned Typst.
check: verify test-render

static-checks: format-check lint typecheck

lint:
    pnpm lint

typecheck:
    pnpm typecheck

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
