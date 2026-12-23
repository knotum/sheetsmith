/**
 * The registry holds exactly the codes the source raises. The compiler already refuses a code the registry lacks;
 * this finds an entry that nothing raises any more, and a code the compiler cannot see (zod's loose `params`).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";

import { errorCodes } from "./error-codes.ts";
import { toolDir } from "./paths.ts";

const registered = Object.keys(errorCodes);
const areas = new Set(registered.map((code) => code.split("/", 1)[0]));

/** Every code literal in `src/` outside types and comparisons, and `<area>/<name>` for each area `validate` gets. */
function raisedCodes(): string[] {
  const codes = new Set<string>();
  const validated = new Set<string>();
  const names = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isTypeNode(node)) return;
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken
    )
      return;
    if (ts.isStringLiteralLike(node)) {
      const [area, name, ...rest] = node.text.split("/");
      if (areas.has(area) && /^[a-z-]+$/.test(name ?? "") && rest.length === 0)
        codes.add(node.text);
    } else if (ts.isTemplateExpression(node)) {
      const match = /^`\$\{area\}(\/[a-z-]+)`$/.exec(node.getText());
      if (match?.[1] !== undefined) names.add(match[1]);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.getText() === "validate"
    ) {
      const area = node.arguments.at(-1);
      if (area !== undefined && ts.isStringLiteral(area))
        validated.add(area.text);
    }
    ts.forEachChild(node, visit);
  };
  const files = readdirSync(path.join(toolDir, "src"), {
    recursive: true,
    encoding: "utf8",
  }).filter((file) => /(?<!\.test)\.ts$/.test(file));
  for (const file of files.filter((name) => name !== "error-codes.ts")) {
    const source = readFileSync(path.join(toolDir, "src", file), "utf8");
    visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true));
  }
  for (const area of validated)
    for (const name of names) codes.add(area + name);
  return [...codes].sort();
}

it("registers exactly the error codes the source raises", () => {
  expect(raisedCodes()).toEqual(registered.toSorted());
});
