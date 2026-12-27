/**
 * The word bank (docs/specs/wordbank.md): `wordbank: { words: […] }`, a box of the words students choose from. Every
 * entry is printed for students, so the author lists them all: nothing is taken from the gaps (W-01).
 */
import { z } from "zod";

import { refuseKeys } from "./one-key.ts";
import { inline } from "./values.ts";

const FEWEST = "a word bank needs at least two entries to choose from";

export const wordbank = refuseKeys(
  z
    .strictObject({
      words: z
        .array(inline)
        .min(2, FEWEST)
        .describe(
          "The entries, at least two: words, phrases or formulas (inline text, no gaps). Students see all of them, in an order that follows from the entries alone.",
        ),
    })
    .describe(
      "A box of words to choose from: { words }. Everything in it is printed for students; it takes nothing from the gaps.",
    ),
  {
    auto: "Students see every entry, so the bank never collects the answers of gaps by itself: remove auto and write each entry into words, with a few that fit no gap.",
    extra:
      "There is one list for all entries: move these into words. No file for students then says which entries are the extra ones.",
  },
);

export type Wordbank = z.output<typeof wordbank>;
