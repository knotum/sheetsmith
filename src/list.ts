/**
 * `sheetsmith list` without the printing (docs/specs/list.md): finds the content root's worksheets by what a tutor
 * remembers about them. It only reads: no lock, no theme, no fonts, no Typst and no file below `build/`.
 *
 * A worksheet is listed only if it loads without an error, as `new --from` demands of the one it copies. Loading
 * builds the IR in memory, answers included, so `metadata` names each field that may leave this module. The errors of
 * a worksheet can quote its answers: only their codes and the first place are passed on.
 */
import {
  discoverDocuments,
  findRoot,
  type DocumentEntry,
} from "./config/discover.ts";
import { loadConfig } from "./config/load.ts";
import type { Config } from "./config/schema.ts";
import { loadDocument } from "./document/load.ts";
import type { Diagnostic } from "./errors.ts";
import type { IrMeta } from "./ir/schema.ts";
import { nameIn } from "./locale/tag.ts";

export interface ListedDocument extends DocumentEntry {
  /** The subject's name in the worksheet's language. */
  readonly subjectName: string;
  readonly title: string;
  readonly topic: string;
  readonly unit: string | undefined;
  readonly level: IrMeta["level"];
  /** Its own `lang`, else the config's. */
  readonly lang: string;
  /** In minutes. */
  readonly duration: number | undefined;
  readonly tags: readonly string[];
}

export interface ListReport {
  readonly root: string;
  /** The worksheets that match, sorted by subject and slug. */
  readonly documents: readonly ListedDocument[];
  /** How many worksheets were searched: all without an error. */
  readonly searched: number;
  /** The files, or empty folders, that could not be searched, whatever the query. */
  readonly skipped: readonly string[];
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * Lists the worksheets that match every word of `query`; all of them without a word.
 *
 * @throws {SheetsmithError} `config/not-found` without a content root
 */
export function listContent(options: {
  readonly cwd: string;
  readonly root?: string | undefined;
  readonly query: string;
}): ListReport {
  const root = findRoot(options.cwd, options.root);
  const config = loadConfig(root);
  if (!config.ok) {
    // Without the config, languages and subject names would be guesses.
    const { diagnostics } = config;
    return { root, documents: [], searched: 0, skipped: [], diagnostics };
  }

  const discovered = discoverDocuments(root);
  const skipped = discovered.diagnostics.flatMap(({ code, location }) =>
    code === "config/missing-document" && location ? [location.file] : [],
  );
  const invalid: Diagnostic[] = [];
  const valid: ListedDocument[] = [];
  for (const entry of discovered.documents) {
    const loaded = loadDocument(entry.file, {
      root,
      config: config.value,
      subjectFolder: entry.subject,
      slug: entry.slug,
    });
    if (loaded.ok) {
      valid.push(metadata(entry, loaded.value.ir.meta, config.value));
    } else {
      skipped.push(entry.file);
      invalid.push(withoutQuotes(entry, loaded.diagnostics));
    }
  }

  const matches = matcher(options.query);
  return {
    root,
    documents: valid.filter((document) =>
      matches([
        document.slug,
        document.subject,
        ...Object.values(config.value.subjects[document.subject] ?? {}),
        document.title,
        document.topic,
        document.unit ?? "",
        ...document.tags,
        document.lang,
      ]),
    ),
    searched: valid.length,
    skipped,
    diagnostics: [...discovered.diagnostics, ...invalid],
  };
}

const metadata = (
  { slug, subject, file }: DocumentEntry,
  meta: IrMeta,
  config: Config,
): ListedDocument => ({
  slug,
  subject,
  file,
  subjectName: nameIn(config.subjects[subject] ?? {}, meta.lang) ?? subject,
  title: meta.title,
  topic: meta.topic,
  unit: meta.unit,
  level: meta.level,
  lang: meta.lang,
  duration: meta.duration,
  tags: meta.tags ?? [],
});

/** One error for all of a worksheet's: their codes and the first place, without the messages and hints. */
function withoutQuotes(
  { slug }: DocumentEntry,
  diagnostics: readonly Diagnostic[],
): Diagnostic {
  const codes = [...new Set(diagnostics.map(({ code }) => code))].join(", ");
  const location = diagnostics[0]?.location;
  return {
    code: "list/invalid-document",
    message: `the worksheet "${slug}" is not listed, it has errors: ${codes}`,
    hint: `Run sheetsmith check ${slug} with the same --root for the details. They can quote answers.`,
    ...(location === undefined ? {} : { location }),
  };
}

/**
 * Whether every word of `query` occurs in one of the given fields, ignoring case. A word of one or two letters or
 * digits must be a whole word there: `de` finds the language, not every "Federpendel".
 */
function matcher(query: string): (fields: readonly string[]) => boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return (fields) => {
    const folded = fields.map(fold);
    const whole = new Set(
      folded.flatMap((field) => field.split(/[^\p{L}\p{M}\p{N}]+/u)),
    );
    return words.every((word) =>
      /^[\p{L}\p{N}]{1,2}$/u.test(word)
        ? whole.has(word)
        : folded.some((field) => field.includes(word)),
    );
  };
}

/** Composed, so that an umlaut typed as two characters equals one typed as one. */
const fold = (text: string): string => text.normalize("NFC").toLowerCase();
