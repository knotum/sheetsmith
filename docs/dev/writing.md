# Writing documentation

Start with the task a reader wants to complete. For example, “How do I print just
the student copies?” belongs beside the build command. Someone asking how answers
stay out of those copies needs the explanation of the rendering pipeline.

## Choose a home

| Reader's question | Where to answer it | Sheetsmith example |
| --- | --- | --- |
| What can I do here, and how do I try it? | README | [Install it and build a sample](../../README.md#quickstart) |
| How do I make my own? | Tutorial with a complete input and an observable result | [First worksheet](../public/index.md) |
| Which values are valid? | Reference beside the relevant task, linked to the schema | [Writing space](../public/authoring.md#writing-space-and-page-breaks) |
| Why does it work this way? | Developer guide | [Student output](architecture.md#student-output) |
| What behaviour have we agreed to implement? | Specification | [Requirements](../specs/core.md#requirements) |
| Which checks apply to my change? | Contributor instructions and testing guide | [Test commands](../testing.md#commands) |

Give each detail one primary home. Link directly to it from other pages. Repeat a
short safety warning at the point of action when missing it could cause harm.

## Edit for the next reader

- Open with a concrete input and outcome. Put the first runnable command before a
  catalogue of options. Say where to run it and what to open or inspect afterwards.
- Follow one example through the task. Label fragments, show the file they fit into
  and keep prerequisites beside the step that needs them.
- Use headings people can search for. Put literal flags, keys and error codes in
  code spans. Keep comparisons in tables and procedures in execution order.
- Give a likely cause and correction together. For example, if a table reports
  `schema/column-count`, count the headers and give each row that many cells.
- Describe current behaviour. Mark limitations where they affect the next step.
  Keep planned work, issue history and internal implementation milestones in the spec.
- Prefer portable Markdown, fenced code with language names and relative links.
  Use synthetic examples. Check captions and alternative text before sharing output.

## Publish a user guide

The [Knotum documentation site](https://docs.knotum.io/sheetsmith) publishes the pages
that [manifest.json](../public/manifest.json) lists, in that order. A page outside the
manifest stays unpublished. The site builds from a pinned commit, so a merged change
appears once a release moves that pin. The site's [specification][product-docs] defines
the rules. A page that breaks them stops the site's build.

- Write for a reader with an installed copy, in their own worksheet folder: `sheetsmith build class-trip`, without
  `pnpm`, and with `--root` only to explain that option. The README's [Development](../../README.md#development)
  section explains a checkout.
- [A test](../testing.md#layers) runs the commands in `index.md`, `first-lesson.md`, `agent-guide.md` and `handout.md` as
  printed. Put one command on a line in an `sh` block, and output, briefs or fragments in a block of another kind.
  After an edit, run [`just bundle-test`](../testing.md#commands).
- Add a new page to the manifest. Its file path becomes its URL, so a rename breaks
  incoming links. Use lowercase letters, digits and hyphens in file names.
- Open each page with one H1. The site uses it as the title. Write no frontmatter
  and no raw HTML. An HTML comment is allowed, and the site does not show it.
- Use relative links to files, not folders, inside this repository and `https:` links
  elsewhere. A link to another listed page becomes a link on the site. A link to any
  other file outside `docs/public/assets/` opens that file on GitHub at the pinned
  commit. Every target and anchor must exist.
- Put images and downloads in `docs/public/assets/`. The site accepts PNG, JPEG and
  WebP images and PDF, YAML, JSON, CSV and TXT downloads. It does not accept SVG yet,
  so export a figure as PNG or WebP.

[product-docs]: https://github.com/knotum/docs/blob/main/docs/specs/product-documentation.md

## Maintain both languages

Keep the English guide in `docs/public/` and its German counterpart at the same relative path under
`docs/public/de/`. For example, [Commands](../public/commands.md) and
[Befehle](../public/de/commands.md) describe the same CLI. Finish the feature first if that helps.
Before handoff, check the final behaviour against both pages, including warnings and examples.
An internal change that preserves behaviour only needs a short explanation in the handoff.

- Use the English text as the source for changes. Translate the task and its outcome in natural German.
  Address the reader as *du* and explain terminal steps to teachers who may be running their first command.
- Keep one page list in [manifest.json](../public/manifest.json). Translate the product description and
  explicit navigation labels under `de`. The first heading supplies all other page titles.
- Link to a German sibling by its file name and check the German heading anchor. Links to the repository
  outside the translation directory need one more `../`. Mark a link to an English-only guide as English.
- Keep flags, YAML keys, error codes, file names and literal terminal output intact. A German guide can use
  an English worksheet. Choose the worksheet language explicitly when a step relies on the sample text.
- After regenerating the English field or error reference, compare the changed entries with the German
  tables. Match fields by section and key and errors by code. Keep the German explanations in the guide.
- Check examples, links, screenshots and instructions for sharing student copies in each affected guide.
  Report the reviewed pages and any gaps in the usual handoff.

| English | German |
| --- | --- |
| worksheet | Arbeitsblatt |
| worked solutions | Musterlösungen |
| answer key | Ergebnisübersicht |
| student copy | Schülerfassung |
| handout | Schülerausgabe |
| writing space | Platz zum Schreiben |
| subject | Fach |

## Review a change

1. **Findability.** Can a new reader reach the relevant task from the README by
   following named links? Can a contributor locate the corresponding contract?
2. **Reproducibility.** Run each changed example with the documented toolchain
   and a clean output folder. Compare names and contents with the promised result.
   Validate fragments inside a complete input. Record anything you could not run.
3. **Accuracy.** Check defaults and options against the current CLI, schema and
   behaviour. Resolve discrepancies before describing a feature as available.
4. **Coverage.** When splitting a page, map each old topic to its destination.
   Preserve exceptions, limits, attribution and safety guidance. Check incoming
   links as well as links in the edited pages, including heading anchors.
5. **Maintenance.** Update the relevant page with the code change. Edit the README
   when the purpose, first run, expected output or navigation changes. A new flag
   usually needs just a reference entry and, if useful, a short example.

## Apply the same review elsewhere

Choose the smallest meaningful result for the product. For a library, show a call
and its return value. For an API, show a synthetic request and expected response,
then link to the generated contract. For a CLI, show the command and its output.
Keep a short guide on one page until readers need separate entry points.

A useful final test is to give a fresh reader just the README and ask them to
produce that result, change one input and find the rule that explains the change.
Fix the first place they need help.
