/**
 * JPEG files without their private metadata (docs/specs/photos.md). Typst writes the bytes of a JPEG into the PDF as
 * they are, so what a camera or an editor stored beside the picture - place, time, device, names, a preview of the
 * uncropped photo - would reach the students. `cleanJpeg` copies only the segments on a list of what the picture
 * needs; everything else is dropped, known or not.
 *
 * It reads the segments, not the picture: the compressed image data is copied byte for byte, without loss.
 */

/** The cleaned file, or why it cannot be cleaned: a clause that follows "the JPEG", such as "ends too early". */
export type CleanedJpeg =
  | { readonly ok: true; readonly bytes: Buffer }
  | { readonly ok: false; readonly reason: string };

/** The first bytes of every JPEG: the start-of-image marker and the first byte of the next one. */
export const JPEG_SIGNATURE = Uint8Array.of(0xff, 0xd8, 0xff);

const START = 0xd8;
const END = 0xd9;
const SCAN = 0xda;
const APP0 = 0xe0;
const APP1 = 0xe1;
const APP2 = 0xe2;
const APP14 = 0xee;
const COMMENT = 0xfe;

/**
 * What decoding needs: baseline, extended and progressive frames (C0 to C2), Huffman (C4) and quantisation (DB)
 * tables, scans (DA) and restart intervals (DD).
 */
const PICTURE = new Set([0xc0, 0xc1, 0xc2, 0xc4, 0xdb, SCAN, 0xdd]);

const EXIF = Buffer.from("Exif\0\0", "latin1");
const JFIF = Buffer.from("JFIF\0", "latin1");
const ICC = Buffer.from("ICC_PROFILE\0", "latin1");
const ADOBE = Buffer.from("Adobe", "latin1");

const startsWith = (bytes: Buffer, prefix: Uint8Array): boolean =>
  bytes.subarray(0, prefix.length).equals(prefix);

export const isJpeg = (bytes: Buffer): boolean =>
  startsWith(bytes, JPEG_SIGNATURE);

/** Ends the reading of a file that is not cleaned; caught in `cleanJpeg`. */
class Refusal extends Error {}

/**
 * The JPEG file `source` with the picture, its colour information (JFIF without its thumbnail, the ICC profile, the
 * Adobe segment) and its Exif orientation, which Typst follows. A file whose segments cannot be read with certainty
 * is refused. Cleaning a cleaned file changes nothing.
 */
export function cleanJpeg(source: Buffer): CleanedJpeg {
  try {
    return { ok: true, bytes: clean(source) };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, reason: error.message };
    throw error;
  }
}

function clean(source: Buffer): Buffer {
  if (!isJpeg(source)) throw new Refusal("has no JPEG content");
  const kept: Buffer[] = [];
  const profile: Buffer[] = [];
  let jfif: Buffer | undefined;
  let orientation: number | undefined;
  let scanned = false;
  let at = 2;
  for (;;) {
    if (at >= source.length) throw new Refusal("ends too early");
    if (source[at] !== 0xff) throw new Refusal("has unknown data in it");
    // A marker may be preceded by any number of fill bytes.
    while (source[at] === 0xff) at++;
    const marker = source[at];
    at++;
    if (marker === END) break;
    if (at + 2 > source.length) throw new Refusal("ends too early");
    const start = at;
    at += source.readUInt16BE(start);
    if (at < start + 2 || at > source.length) {
      throw new Refusal("ends too early");
    }
    const payload = source.subarray(start + 2, at);
    if (marker === undefined) throw new Refusal("ends too early");
    if (PICTURE.has(marker)) {
      kept.push(segment(marker, payload));
      if (marker !== SCAN) continue;
      scanned = true;
      const end = scanEnd(source, at);
      kept.push(source.subarray(at, end));
      at = end;
    } else if (marker === APP0 && startsWith(payload, JFIF)) {
      if (payload.length < 14) throw new Refusal("has a broken JFIF header");
      // Version, unit and density; the size of the thumbnail becomes 0 × 0.
      jfif ??= Buffer.concat([payload.subarray(0, 12), Buffer.alloc(2)]);
    } else if (marker === APP1 && startsWith(payload, EXIF)) {
      // Typst follows the first Exif segment before the picture.
      if (!scanned) orientation ??= orientationOf(payload.subarray(6));
    } else if (marker === APP2 && startsWith(payload, ICC)) {
      profile.push(payload);
    } else if (marker === APP14 && startsWith(payload, ADOBE)) {
      if (payload.length < 12) throw new Refusal("has a broken Adobe segment");
      kept.push(segment(marker, payload.subarray(0, 12)));
    } else if (marker !== COMMENT && (marker < APP0 || marker > 0xef)) {
      throw new Refusal(
        `is of a kind that is not supported (marker ${marker.toString(16).toUpperCase()})`,
      );
    }
  }
  if (!scanned) throw new Refusal("has no picture");
  checkProfile(profile);
  return Buffer.concat([
    Uint8Array.of(0xff, START),
    ...(jfif === undefined ? [] : [segment(APP0, jfif)]),
    ...(orientation === undefined || orientation === 1
      ? []
      : [segment(APP1, exifOrientation(orientation))]),
    ...profile.map((part) => segment(APP2, part)),
    ...kept,
    Uint8Array.of(0xff, END),
  ]);
}

function segment(marker: number, payload: Uint8Array): Buffer {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

/** Where the image data that starts at `from` ends: at the next marker that is neither a stuffed FF nor a restart. */
function scanEnd(source: Buffer, from: number): number {
  let at = source.indexOf(0xff, from);
  while (at !== -1 && at + 1 < source.length) {
    const next = source[at + 1] ?? 0;
    if (next === 0xff) at++;
    else if (next === 0 || (next >= 0xd0 && next <= 0xd7)) {
      at = source.indexOf(0xff, at + 2);
    } else return at;
  }
  throw new Refusal("ends too early");
}

/** The orientation (1 to 8) in the first directory of the TIFF structure `tiff`; 1, upright, when it names none. */
function orientationOf(tiff: Buffer): number {
  const unreadable = () =>
    new Refusal("has Exif data whose orientation cannot be read");
  const order = tiff.toString("latin1", 0, 2);
  if (order !== "II" && order !== "MM") throw unreadable();
  const read = (at: number, length: 2 | 4): number => {
    if (at + length > tiff.length) throw unreadable();
    return order === "II"
      ? tiff.readUIntLE(at, length)
      : tiff.readUIntBE(at, length);
  };
  if (read(2, 2) !== 42) throw unreadable();
  const directory = read(4, 4);
  const count = read(directory, 2);
  for (let index = 0; index < count; index++) {
    const entry = directory + 2 + index * 12;
    if (read(entry, 2) !== 0x0112) continue;
    // One value of the type SHORT. Cameras write 0 for "unknown", which every viewer shows upright.
    if (read(entry + 2, 2) !== 3 || read(entry + 4, 4) !== 1) {
      throw unreadable();
    }
    const value = read(entry + 8, 2);
    if (value > 8) throw unreadable();
    return value === 0 ? 1 : value;
  }
  return 1;
}

/** An Exif payload that holds `orientation` and nothing else. */
function exifOrientation(orientation: number): Buffer {
  // Big-endian TIFF, one directory at 8 with one entry: tag 0112, SHORT, count 1, the value; no next directory.
  const tiff = Buffer.alloc(26);
  tiff.write("4d4d002a0000000800010112000300000001", "hex");
  tiff.writeUInt16BE(orientation, 18);
  return Buffer.concat([EXIF, tiff]);
}

/**
 * Holds the ICC segments `parts` to one whole profile: numbered 1 to n in order, of the size its header names, with the
 * signature of every profile. The label alone would let any data pass.
 */
function checkProfile(parts: readonly Buffer[]): void {
  if (parts.length === 0) return;
  const profile = Buffer.concat(parts.map((part) => part.subarray(14)));
  if (
    parts.some(
      (part, index) => part[12] !== index + 1 || part[13] !== parts.length,
    ) ||
    profile.length < 128 ||
    profile.readUInt32BE(0) !== profile.length ||
    profile.toString("latin1", 36, 40) !== "acsp"
  ) {
    throw new Refusal("has a broken colour profile");
  }
}
