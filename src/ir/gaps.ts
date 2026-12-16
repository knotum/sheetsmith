/**
 * The gaps of an IR in document order, each with its owner (spec: _Gaps_, "Ownership"): what the checks after the
 * IR builder read, such as `lint/missing-solution`, which exempts a part that owns a gap. The builder assigns the
 * owners (`build.ts`); this module only reads them, from text gaps (`{{…}}`) and from the `gaps` of formulas.
 */
import type { GapWidth } from "../text/nodes.ts";
import type { Ir } from "./schema.ts";
import { walkIr } from "./walk.ts";

/** One gap: a text gap's answer is text, a math gap's is LaTeX. */
export interface IrGap {
  readonly kind: "text" | "math";
  readonly answer: string;
  readonly width: GapWidth;
  readonly owner: string;
}

/** Every gap of `ir`, in document order. */
export function* gapsOf(ir: Ir): Generator<IrGap> {
  for (const visit of walkIr(ir)) {
    if (visit.kind !== "node") continue;
    const { node } = visit;
    if (node.type === "gap") {
      const { answer, width, owner } = node;
      yield { kind: "text", answer, width, owner };
    } else if (node.type === "math" || node.type === "math_display") {
      for (const { answer, width, owner } of node.gaps ?? []) {
        yield { kind: "math", answer, width, owner };
      }
    }
  }
}

/** The ids of the parts and problems of `ir` that own at least one gap. */
export const gapOwners = (ir: Ir): ReadonlySet<string> =>
  new Set([...gapsOf(ir)].map(({ owner }) => owner));
