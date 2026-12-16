/** File system questions that several checks ask. */
import { statSync } from "node:fs";

/** Whether `file` exists and is a regular file (or a link to one), not a directory. */
export const isFile = (file: string): boolean =>
  statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
