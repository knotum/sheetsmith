# Spec amendment: Creating worksheets

> Status: Experimental, second lab run, 2026-12-24. Applies to the local branch `sheetsmith-lab` only and is not signed
> off by the maintainer. Where it is silent, [core](core.md) and the [lab amendment](lab.md) apply. It brings core's
> phase D command `sheetsmith new` forward.

Goal: from a blank folder to a printable worksheet with one command and no file written by hand. The user guide has the
[behaviour](../user/commands.md#create-a-worksheet) and the [tutorial](../user/index.md). This page has the reasons.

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
| N-11 | No `.gitignore` is written. The tutorial says to ignore `build/` and to keep students out of the repository. | All output lies in `build/`, but every `document.yaml` holds the answers too, so ignoring `build/` would not make a repository safe to share. A folder given with `--root` can also belong to a repository with its own rules. Users of Git add one line. | Write `/build/` to a new root that has no `.gitignore`. |

## Rules

- **Check first.** The source passes the same YAML, schema, lint and text checks as a file on disk before anything is
  written. A title that cannot be used, for example with a gap in it, therefore fails early.
- **Create exclusively.** Folders and files are created one by one and only if they do not exist. A failure removes what
  this run created, in reverse order. Folders are removed only when empty, so another program's files survive. This is
  a rollback, not a transaction: a killed process or a power cut can leave folders behind.
- **Stay inside.** Both names match the id pattern, so they hold no `/`, `.` or `..`. `documents` and the subject folder
  must be real folders. The document search does not follow a linked subject folder. It does follow a linked
  `documents`, so `new` is stricter there than `check` and `build`: it writes nothing outside the content root.
  `theme-assets` is refused as a slug, because `build/` uses that name.
- **Print commands that work.** They repeat the caller's `--root`, quoted for a POSIX shell, and the way Sheetsmith was
  started: `pnpm sheetsmith`, `node <path>` or `sheetsmith`.

New error codes: `new/exists`, `new/nested-root`, `new/no-starter`, `new/not-a-folder`, `new/not-empty`,
`new/title`, `new/tool-folder` and `new/write-failed`. They have no place in a file. `config/duplicate-slug`,
`lint/unknown-subject` and `lint/subject-name` keep their meaning.

## Left open

- Sample content per subject, more than one sample, and a wizard.
- `--format json` for the created files.
