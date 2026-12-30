# Spec amendment: Creating worksheets

> This [lab amendment](lab.md#second-lab-run) extends [core](core.md).
> It brings core's
> phase D command `sheetsmith new` forward.

Goal: from a blank folder to a printable worksheet with one command and no file written by hand. The user guide has the
[behaviour](../public/commands.md#create-a-worksheet) and the [tutorial](../public/index.md). This page has the reasons.

## Decisions

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| N-01 | A new root needs `--root`, or an empty current folder (hidden entries do not count). | A mistyped folder or a run in the wrong place creates nothing. A folder with a README needs `--root .`. | Relax `targetRoot`. |
| N-02 | With `--root`, other files are fine, but `documents`, `build` and the config name must be free, in any case. | Sheetsmith reads and rewrites these. `Documents` in a home folder is the same folder on some file systems. | As above. |
| N-03 | No new root in the tool's own folder, except in a folder below `build/`, nor inside another content root. | `pnpm sheetsmith` runs in the checkout, so a relative `--root` lands there easily. `build/` is ignored by Git and holds the lab's scratch roots. As a root itself, it would block them all as nested. | As above. |
| N-04 | An unknown subject in an existing root is an error with the line to add. The config is never edited. | The config is the user's, with comments and order to keep. It costs one manual edit per subject. | An explicit flag could add the line. |
| N-05 | One sample per language, the same for every subject, about planning a class trip. | It is complete and shows squares, lines and choices on one page. In a history folder it is plainly a sample. Matching content needs templates, which are out of scope. | Add samples in `starter.ts`. |
| N-06 | The sample has no formula and no figure. | An existing theme may lack a math font, which would fail the first build. The tutorial links to formulas. | Edit the sample. |
| N-07 | The title comes from the sample, not from the slug. | A slug has no umlauts and would not match the exercises. | `--title`. |
| N-08 | The document always has `lang`. It is the config's tag if that has the language asked for (`de-CH` for `de`). | A later change of the config's language cannot put English labels on a German text. | Drop the line. |
| N-09 | No author, licence, `max_pages` or editor schema path is written. | The first two are the user's to grant. A budget could fail under another theme. A schema path would depend on where the tool lies. | Add them by hand. |
| N-10 | Common subject keys get an English and a German name. Any other key gets its own words as the name, in one language. | `maths` prints “Mathematik” on a German sheet. A key such as `franzoesisch` prints without its umlaut until the config is edited. | Edit the config. |
| N-11 | No `.gitignore` is written. The [tutorial](../public/index.md#hand-it-out) gives the two lines to ignore `/build/` and `/handout/`. | An existing folder can belong to a repository with its own rules. The worksheet sources still hold answers, so keep the repository private. | Write both lines to a new root that has no `.gitignore`. |

## Copying a worksheet

Goal: base a worksheet on a fixture or on one's own with one command, `new <subject>/<slug> --from <document.yaml>`.
The original is only read. The target goes through the same checks, exclusive writes and rollback as the sample.

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| N-12 | A flag of `new`, not a command of its own. | The rules for the target are the same, and `new` already guards them. | Remove the flag and `src/new/source.ts`. |
| N-13 | The source is a real `documents/<subject>/<slug>/document.yaml` in a content root with a valid config, and passes the check. No links on the way below the root. | Its config gives the language and the subject's names. An error is fixed once, in the original, instead of in each copy. | Relax `readWorksheet`. |
| N-14 | `document.yaml` is copied byte for byte, so `--title` and `--lang` are refused with `--from`. | Comments, ids and order stay. The title is changed by hand. A relative editor schema path in a comment can stop working. | Allow an override that edits one line. |
| N-15 | The subject must be the same. | `subject` is in the text, so another folder would need an edit. | As above. |
| N-16 | The language must not change. A new root takes the source's tag. In an existing root, a source without `lang` is refused if the config's `lang` differs. | German text would otherwise get English labels. The hint leads to a new root, and to a `lang` line in the copy there, never to an edit of the original, which can be a tracked fixture. This is checked before the subject, so nobody edits the config in vain. It costs a second copy. | Write the line into the copy. |
| N-17 | A new root takes the subject's names from the source's config, and nothing else. Theme, paper, `header_fields` and licence are the target's. | Names such as “Französisch” cannot be derived from the key. The other settings belong to a root, not to a worksheet. The copy can therefore look different. If the licence in effect changes, a `note:` line names both. No licence is written, because granting one is the user's decision. | Copy more keys. |
| N-18 | Only image files that a figure names in `src` are copied, including those in solutions, each at the same relative path. | Scripts, notes, hidden files and output stay behind. A photo keeps its metadata in the copy. The build removes it from the PDFs, as before. | None needed. |
| N-19 | An image outside the worksheet's folder, behind a link or in a hidden folder is refused. So is one without `source` and `license`, which only its script excuses. | The copy must work alone and reveal nothing by surprise. Without the script it would fail its first check. | Copy such images to `figures/` and rewrite `src`. |

## Command help

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| N-20 | `--help` or `-h` after any command prints that command's help with status 0, before the other arguments are judged. The parser decides, so an option's value and anything after `--` never count. | Whoever asks for help often has a wrong command line already. A bare `--title --help` stays a usage error, as before. The usage and summary are those of the root help. Only options and examples are added, and the guide keeps the details. | Remove `stopForHelp` and the `options` and `examples` in `src/cli/main.ts`. |
| N-25 | The worksheet examples follow `class-trip` in the reader's own folder. The first example of `new` creates it in an empty folder. `inspect` reads the PDF that the `handout` example creates. A copy started as `node …/sheetsmith.mjs` or with pnpm prints its full path. Only `update` always shows the installed command and asks for a network connection. | An installed copy has no fixtures. The worksheet examples need a folder outside the checkout. The checkout itself cannot update an installation. | Print paths into `fixtures/content` again. |

## Working beside unfinished drafts

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| N-21 | With a slug, `check`, `build`, `watch` and `handout` turn a `config/missing-document` of another name into a note with its hint. It stays an error for its own name, and for the whole root. The name is that of the folder or the misplaced file. For `documents/<name>/document.yaml` it is `<name>`. Names must match exactly, including case. | An empty draft folder blocked the handout of a finished worksheet. A document that would silently never build is still named every time. A misplaced file with an unexpected name is only a note. So is a draft `Ramp` beside `ramp`, because a single slug is looked up with the same exact match. The lower-case comparison in `handout` is separate. It keeps a numbered folder from colliding with the name of another worksheet. | Drop `isNote` in `src/check.ts`. |
| N-22 | `config/duplicate-slug` stays an error for every slug. | Two worksheets would share one output folder. An unrelated pair still blocks, which is the safe side. | Compare the slug as in N-21. |
| N-23 | `new` refuses the name of an unfinished draft under N-21 before writing. | The new worksheet would fail its first check. The author must fix that draft or choose another name. | Remove the draft check in `refuseTaken`. |
| N-24 | `new --from` refuses a path that leaves the worksheet folder and returns through its name. The diagnostic suggests a local `src`. | Otherwise editing the copied image could have no effect. Even a copy under the same name must be portable. A path such as `figures/../figures/a.svg` still works. | Rewrite affected paths in the copy instead, revising N-14. |

## Rules

- **Check first.** The source passes the same YAML, schema, lint and text checks as a file on disk before anything is
  written. A title that cannot be used, for example with a gap in it, therefore fails early.
- **Create exclusively.** Folders and files are created one by one and only if they do not exist. A failure removes what
  this run created, in reverse order. Folders are removed only when empty, so another program's files survive. This is
  a rollback, not a transaction: a killed process or a power cut can leave folders behind.
- **Stay inside.** Both names match the id pattern, so they hold no `/`, `.` or `..`. `documents` and the subject folder
  must be real folders. The document search does not follow a linked subject folder. It does follow a linked
  `documents`, so `new` is stricter there than `check` and `build`: it writes nothing outside the content root.
  The [shared build inputs](core.md#render-pipeline) are hidden, so `theme-assets` is a valid slug.
- **Print commands that work.** They repeat the caller's `--root`, quoted for a POSIX shell, and the way Sheetsmith was
  started: `pnpm sheetsmith`, `node <path>` or `sheetsmith`.

New error codes: `new/exists`, `new/from-figure`, `new/from-file`, `new/from-language`, `new/from-subject`, `new/nested-root`, `new/no-starter`, `new/not-a-folder`, `new/not-empty`,
`new/title`, `new/tool-folder` and `new/write-failed`. Only `new/from-figure` points into a file. `config/missing-document`, `config/duplicate-slug`,
`lint/unknown-subject` and `lint/subject-name` keep their meaning.

## Left open

- Sample content per subject, more than one sample, and a wizard.
- `--format json` for the created files.
