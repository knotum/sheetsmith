/**
 * The font files of a theme's `fonts/` as Typst sees them: their family names and whether they can set math. Typst
 * sets a formula only with a font that has an OpenType `MATH` table, and with `--ignore-system-fonts` a math font
 * that is missing is an error inside Sheetsmith's package rather than a warning at the token (verified). The build
 * therefore checks the theme's math font itself before a document with formulas is rendered (`src/render/math.ts`).
 *
 * Only what that check needs is read from the files (OpenType specification, "Organization of an OpenType font"):
 * the table directory, and the family names (name ids 1 and 16) of the `name` table. Themes hold TTF or OTF files
 * (spec: _Fonts_); anything else in `fonts/`, such as a licence file, is skipped.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export interface FontFace {
  readonly file: string;
  /** The family names the file states: its family (name id 1) and typographic family (name id 16). */
  readonly families: readonly string[];
  /** Whether the file has a `MATH` table, without which Typst sets no formula. */
  readonly math: boolean;
}

/** The sfnt versions of TrueType and CFF-based OpenType files. */
const SFNT_VERSIONS = new Set([0x00010000, 0x4f54544f, 0x74727565]);

/** The family name ids: family, and typographic family. */
const FAMILY_NAME_IDS = new Set([1, 16]);

/** Every TTF or OTF file in `dir`, with its family names. */
export function fontFaces(dir: string): FontFace[] {
  return readdirSync(dir)
    .filter((name) => /\.(?:ttf|otf)$/i.test(name))
    .sort()
    .flatMap((name) => {
      const file = path.join(dir, name);
      const face = readFace(readFileSync(file));
      return face === undefined ? [] : [{ file, ...face }];
    });
}

/** The family names and the math table of one font file; nothing for a file that is not an sfnt font. */
function readFace(
  data: Buffer,
): { families: string[]; math: boolean } | undefined {
  if (data.length < 12 || !SFNT_VERSIONS.has(data.readUInt32BE(0))) {
    return undefined;
  }
  const tables = new Map<string, { offset: number; length: number }>();
  const count = data.readUInt16BE(4);
  for (let index = 0; index < count; index++) {
    const record = 12 + index * 16;
    if (record + 16 > data.length) return undefined;
    tables.set(data.toString("latin1", record, record + 4), {
      offset: data.readUInt32BE(record + 8),
      length: data.readUInt32BE(record + 12),
    });
  }
  const name = tables.get("name");
  const families = name === undefined ? [] : familyNames(data, name.offset);
  return families === undefined
    ? undefined
    : { families, math: tables.has("MATH") };
}

/**
 * The family names in the `name` table at `table`: Unicode and Windows records in UTF-16BE, Macintosh in Roman.
 * Nothing when the table's header lies outside the file (a truncated or corrupt font), so the file counts as no font.
 */
function familyNames(data: Buffer, table: number): string[] | undefined {
  if (table + 6 > data.length) return undefined;
  const count = data.readUInt16BE(table + 2);
  const strings = table + data.readUInt16BE(table + 4);
  const names = new Set<string>();
  for (let index = 0; index < count; index++) {
    const record = table + 6 + index * 12;
    if (record + 12 > data.length) break;
    const platform = data.readUInt16BE(record);
    const nameId = data.readUInt16BE(record + 6);
    const length = data.readUInt16BE(record + 8);
    const start = strings + data.readUInt16BE(record + 10);
    if (!FAMILY_NAME_IDS.has(nameId) || start + length > data.length) continue;
    const bytes = Buffer.from(data.subarray(start, start + length));
    if (platform === 0 || platform === 3) {
      if (length % 2 === 0) names.add(bytes.swap16().toString("utf16le"));
    } else if (platform === 1) {
      // Mac Roman equals Latin-1 for the ASCII names fonts use.
      names.add(bytes.toString("latin1"));
    }
  }
  return [...names];
}
