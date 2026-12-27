import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

/** Lint for the CLI and normaliser: type-aware strict rules on TypeScript, the recommended set on scripts. */
export default defineConfig([
  globalIgnores([
    // Nested Git worktrees have their own source, ESLint config and TypeScript project.
    ".claude/worktrees/",
    "build/",
    "coverage/",
    "dist/",
    ".cache/",
    "fixtures/",
    "vendor/",
  ]),
  js.configs.recommended,
  {
    files: ["**/*.ts"],
    extends: [
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        { allowNumber: true },
      ],
    },
  },
  {
    // zod types the `params` of a custom issue as any map, so the compiler alone misses an unregistered error code.
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            ':matches(CallExpression[callee.property.name=/^(refine|addIssue|custom)$/] > ObjectExpression, ObjectExpression:has(> Property:matches([key.name="code"],[key.value="code"])[value.value="custom"])) > Property:matches([key.name="params"],[key.value="params"]):not([value.type="TSSatisfiesExpression"][value.typeAnnotation.typeName.name="RefinementParams"])',
          message:
            "Write `params: { … } satisfies RefinementParams` (src/schema/validate.ts), so the compiler checks the error code against src/error-codes.ts.",
        },
      ],
    },
  },
  {
    files: ["**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
]);
