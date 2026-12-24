/**
 * The printed order of a matching field's candidates and the comparison of its texts (docs/specs/matching.md, M-01 to
 * M-03). Both read only what is printed: which candidate belongs to which prompt never enters here. The entries of a
 * word bank take the same order (docs/specs/wordbank.md, W-02).
 */
import { createHash } from "node:crypto";

import type { InlineNode, InlineRoot } from "../text/nodes.ts";

/**
 * What `root` reads like, without emphasis, links and spacing, in one Unicode form: two texts with the same reading
 * cannot be told apart on paper. Formulas and code are marked, so that `$m$` differs from the letter m.
 */
export function readingOf(root: InlineRoot): string {
  return root.children
    .map(reading)
    .join("")
    .normalize("NFC")
    .replace(/\p{Cf}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function reading(node: InlineNode): string {
  switch (node.type) {
    case "text":
      return node.value;
    case "code":
      return `\u{1}${node.value}\u{1}`;
    case "math":
      // x_{0} is set as x_0. No formula here has gaps, whose answers would stand in `tex`: the builder refuses them.
      return `\u{2}${node.tex.replace(/\s+/g, "").replace(/(?<!\\)\{([\p{L}\p{N}])\}/gu, "$1")}\u{2}`;
    case "ref":
      return node.printed;
    case "strong":
    case "emph":
    case "link":
      return node.children.map(reading).join("");
    case "gap":
      return "";
  }
}

/**
 * The order in which the candidates with these `readings` are printed, as indices into them: by the SHA-256 digest of
 * the seed and the reading. A digest in hexadecimal digits compares alike in every locale, and unlike the alphabet it
 * does not follow the order the author happened to write the pairs in.
 */
export function candidateOrder(
  readings: readonly string[],
  seed: number,
): number[] {
  const digests = readings.map((text) =>
    createHash("sha256").update(`${seed}\n${text}`, "utf8").digest("hex"),
  );
  const digest = (index: number) => digests[index] ?? "";
  return readings
    .map((_, index) => index)
    .sort((a, b) =>
      digest(a) < digest(b) ? -1 : digest(a) > digest(b) ? 1 : 0,
    );
}
