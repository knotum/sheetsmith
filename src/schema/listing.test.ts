/** Contract (docs/specs/listings.md): indentation and blank lines stay as written, and a tab ends at a multiple of four. */
import { expect, it } from "vitest";

import { listingLines } from "./listing.ts";

it("a listing keeps its indentation and inner blank lines, with spaces for tabs", () => {
  expect(listingLines("  a:\n\tb\tc\n\n ä\t\td  \n\n")).toEqual([
    "  a:",
    "    b   c",
    "",
    " ä      d",
  ]);
});
