/** Text that the CLI prints to be pasted into a POSIX shell. */

/** `text` as one word of a POSIX shell. */
export const shellWord = (text: string): string =>
  /^[A-Za-z0-9_./-]+$/.test(text) ? text : `'${text.replaceAll("'", "'\\''")}'`;

/** A path as one word that no command takes for an option. */
export const shellPath = (file: string): string =>
  shellWord(file.startsWith("-") ? `./${file}` : file);
