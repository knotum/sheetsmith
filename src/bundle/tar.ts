/**
 * Writes a tar archive in the plain ustar format, which GNU tar and the bsdtar of macOS read alike. The system's own
 * `tar` is no option: the flags for a fixed order, date and owner differ between the two, and some versions lack them.
 */

/** A file of an archive. */
export interface ArchiveFile {
  /** The path in the archive, with `/`. */
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly executable: boolean;
}

const BLOCK = 512;

/**
 * The archive of `files`, in their order, piece by piece. All have the date `mtime` (seconds since 1970) and neither an
 * owner nor a group, so the same files give the same bytes. The folders are implied.
 */
export function* tar(
  files: Iterable<ArchiveFile>,
  mtime: number,
): Generator<Uint8Array> {
  for (const file of files) {
    yield header(file, mtime);
    yield file.bytes;
    yield new Uint8Array(-file.bytes.length & (BLOCK - 1));
  }
  yield new Uint8Array(2 * BLOCK);
}

function header({ name, bytes, executable }: ArchiveFile, mtime: number) {
  const block = Buffer.alloc(BLOCK);
  const text = (value: string, offset: number) =>
    block.write(value, offset, "latin1");
  /** A number in octal digits that fill all but the last byte of the field. */
  const octal = (value: number, offset: number, length: number) =>
    text(value.toString(8).padStart(length - 1, "0"), offset);

  const [prefix, base] = splitName(name);
  text(base, 0);
  octal(executable ? 0o755 : 0o644, 100, 8);
  octal(0, 108, 8);
  octal(0, 116, 8);
  octal(bytes.length, 124, 12);
  octal(mtime, 136, 12);
  text("0", 156);
  text("ustar\0" + "00", 257);
  octal(0, 329, 8);
  octal(0, 337, 8);
  text(prefix, 345);

  // The checksum counts its own field as spaces.
  block.fill(" ", 148, 156);
  const sum = block.reduce((total, byte) => total + byte, 0);
  text(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
  return block;
}

/** The two fields of a path: at most 155 characters before a `/` and 100 after it. */
function splitName(name: string): readonly [prefix: string, base: string] {
  // Anything else would need escapes here or in the list of files.
  if (!/^[\w@.+/-]+$/.test(name)) {
    throw new Error(`the archive cannot hold a file with the name ${name}`);
  }
  if (name.length <= 100) return ["", name];
  const slash = name.indexOf("/", name.length - 101);
  if (slash === -1 || slash > 155) {
    throw new Error(`the path is too long for the archive: ${name}`);
  }
  return [name.slice(0, slash), name.slice(slash + 1)];
}
