/**
 * The registry of error codes (spec: _Error codes_): every code the CLI can report, once. `ErrorCode` is the union
 * of its keys, so a misspelt or unregistered code is a type error where it is raised. The hint stays there too, since
 * most hints depend on the context.
 *
 * A code that the spec plans for a later slice is added with the code that reports it.
 */

/** What the registry says about a code. */
export interface ErrorCodeEntry {
  /** The file stem in `docs/specs/` when the rule is in an amendment. Defaults to `core`. */
  readonly spec?: string;
  /** The heading whose rule the code enforces. */
  readonly section: string;
  /** What is wrong, in one line of Markdown. */
  readonly description: string;
}

export const errorCodes = {
  "yaml/anchor-or-tag": {
    section: "YAML conventions",
    description: "An anchor, an alias or a tag.",
  },
  "yaml/comment-after-text": {
    section: "YAML conventions",
    description: "A comment after a plain scalar on the same line.",
  },
  "yaml/control-character": {
    section: "YAML conventions",
    description:
      "A control character other than a line feed, or a tab outside a block scalar.",
  },
  "yaml/double-quoted-backslash": {
    section: "YAML conventions",
    description: "A backslash or `$` in a double-quoted scalar.",
  },
  "yaml/syntax": {
    section: "YAML conventions",
    description: "The file is not valid YAML, or not valid UTF-8.",
  },
  "yaml/unreadable": {
    section: "YAML conventions",
    description: "The file cannot be read.",
  },

  "config/duplicate-slug": {
    section: "Config",
    description: "Two documents share a slug.",
  },
  "config/duplicate-suffix": {
    section: "Config",
    description: "Two file name suffixes are identical when case is ignored.",
  },
  "config/missing-document": {
    section: "Config",
    description: "A file or folder below `documents/` that would never build.",
  },
  "config/missing-field": {
    section: "Config",
    description: "The config lacks a required key.",
  },
  "config/not-found": {
    section: "Config",
    description: "No content root: no `sheetsmith.config.yaml` was found.",
  },
  "config/tool-version": {
    section: "Config",
    description: "The config pins another version of Sheetsmith.",
  },
  "config/unknown-key": {
    section: "Config",
    description: "The config holds a key that does not exist.",
  },
  "config/unknown-slug": {
    section: "CLI",
    description: "No document has the slug given on the command line.",
  },
  "config/wrong-type": {
    section: "Config",
    description: "A config value of the wrong type or form.",
  },

  "schema/column-count": {
    section: "Blocks",
    description:
      "A table's row, `align` or `widths` has another number of entries than its head.",
  },
  "schema/listing-too-long": {
    spec: "listings",
    section: "Contract",
    description: "A code listing has more lines than a single listing allows.",
  },
  "schema/misplaced-fill": {
    section: "Work fields",
    description:
      "A `fill` field sits inside a side block or before another field in its part.",
  },
  "schema/missing-field": {
    section: "Document format",
    description: "A required key is missing.",
  },
  "schema/not-in-this-slice": {
    section: "Requirements",
    description:
      "A key or value reserved for a later version, such as `ruling: mm`.",
  },
  "schema/outside-plot": {
    spec: "plots",
    section: "Contract",
    description:
      "A point is outside the axes, or a line has no visible segment in the plot.",
  },
  "schema/plot-axis": {
    spec: "plots",
    section: "Contract",
    description:
      "An axis runs backwards, has zero length, has too many steps or ends between steps.",
  },
  "schema/plot-expression": {
    spec: "plots",
    section: "Function grammar",
    description:
      "The function uses an unsupported expression or needs too many samples to draw.",
  },
  "schema/problems-and-items": {
    section: "Document fields",
    description: "A document with both `problems` and `items`.",
  },
  "schema/several-types": {
    section: "Work fields",
    description:
      "A single item, work field, figure or plot line has more than one type key.",
  },
  "schema/starter-too-long": {
    spec: "lab",
    section: "Requirements",
    description: "The starter has more lines than the code field has rows.",
  },
  "schema/unknown-key": {
    section: "Document format",
    description: "A key that does not exist.",
  },
  "schema/widths-and-transpose": {
    section: "Blocks",
    description: "A transposed table with `widths`.",
  },
  "schema/wrong-type": {
    section: "Document format",
    description: "A value of the wrong type or form.",
  },

  "text/backslash": {
    section: "Grammar (closed)",
    description: "A backslash that escapes nothing.",
  },
  "text/blockquote": {
    section: "Grammar (closed)",
    description: "A Markdown block quote.",
  },
  "text/code-block": {
    section: "Grammar (closed)",
    description: "A fenced code block.",
  },
  "text/empty": {
    section: "Grammar (closed)",
    description:
      "A text, a list item, a formula or inline code of only whitespace, a gap without an answer, or a link or strong text without content.",
  },
  "text/folded-scalar": {
    section: "YAML conventions",
    description:
      "A line break that YAML folds away, so the line would not print as written.",
  },
  "text/gap-answer": {
    section: "Gaps",
    description: "A gap or a `$` in the answer of a text gap.",
  },
  "text/gap-in-code": {
    spec: "listings",
    section: "Contract",
    description: "A gap in inline code would print its answer.",
  },
  "text/gap-in-math": {
    section: "Gaps",
    description: "A text gap inside a formula.",
  },
  "text/gap-option": {
    section: "Gaps",
    description: "A text gap with an option that does not exist.",
  },
  "text/gap-width": {
    section: "Gaps",
    description: "A text gap with a width that is no size class and no length.",
  },
  "text/heading": {
    section: "Grammar (closed)",
    description: "A Markdown heading.",
  },
  "text/html": {
    section: "Grammar (closed)",
    description: "An HTML tag.",
  },
  "text/image": {
    section: "Grammar (closed)",
    description: "A Markdown image.",
  },
  "text/inside-link": {
    section: "Grammar (closed)",
    description: "A link, a reference or a gap in the text of a link.",
  },
  "text/line-in-code": {
    section: "Grammar (closed)",
    description: "A line inside inline code that would start a block.",
  },
  "text/line-in-math": {
    section: "Grammar (closed)",
    description: "A line inside a formula that would start a block.",
  },
  "text/link-definition": {
    section: "Grammar (closed)",
    description: "A Markdown link definition.",
  },
  "text/link-url": {
    section: "Grammar (closed)",
    description: "A link whose address is not an https address.",
  },
  "text/list-marker": {
    section: "Grammar (closed)",
    description: "A list marker other than `-` or `1.`.",
  },
  "text/list-number": {
    section: "Grammar (closed)",
    description: "An ordered list that is not numbered 1, 2, 3.",
  },
  "text/misplaced-display-math": {
    section: "Grammar (closed)",
    description: "`$$` inside a line of text.",
  },
  "text/nested-list": {
    section: "Grammar (closed)",
    description: "An indented list item.",
  },
  "text/not-inline": {
    section: "Text classes",
    description:
      "A second paragraph, a list or display math in a field of one paragraph.",
  },
  "text/parameter": {
    section: "Decisions",
    description: "`[[…]]`, which is reserved for parameters.",
  },
  "text/raw-typst": {
    section: "Grammar (closed)",
    description: "Raw Typst.",
  },
  "text/reference": {
    section: "Ids and references",
    description: "A reference whose target does not have the form of an id.",
  },
  "text/table": {
    section: "Grammar (closed)",
    description: "A Markdown table.",
  },
  "text/thematic-break": {
    section: "Grammar (closed)",
    description: "A horizontal rule.",
  },
  "text/unclosed": {
    section: "Grammar (closed)",
    description:
      "A delimiter, a gap, a reference or a link that is never closed.",
  },
  "text/unclosed-display-math": {
    section: "Grammar (closed)",
    description: "Display math that is never closed.",
  },
  "text/underscore": {
    section: "Grammar (closed)",
    description:
      "An underscore at the start of a word, which is Markdown emphasis.",
  },
  "text/unpaired-dollar": {
    section: "Grammar (closed)",
    description: "A `$` without its partner.",
  },

  "math/comment": {
    section: "Math",
    description: "A LaTeX comment in a formula.",
  },
  "math/decimal-comma": {
    section: "Math",
    description:
      "A comma between two digits in a language with a decimal comma.",
  },
  "math/gap-answer": {
    section: "Gaps",
    description: "A math gap without an answer, or with another gap in it.",
  },
  "math/gap-width": {
    section: "Gaps",
    description:
      "A math gap whose width is `line`, or no size class and no length.",
  },
  "math/katex": {
    section: "Math",
    description: "KaTeX in strict mode rejects the formula.",
  },
  "math/macro-definition": {
    section: "Math",
    description: "A formula that defines a macro.",
  },
  "math/num": {
    section: "Math",
    description: "A `\\num` whose argument is not a decimal number.",
  },
  "math/style": {
    section: "Rules of the arc",
    description: "A formula that sets a colour or a font size.",
  },
  "math/text": {
    section: "Math",
    description:
      "A text argument in a formula that holds more than plain text.",
  },
  "math/unsupported": {
    section: "Math",
    description:
      "A command, environment, delimiter or argument that the print renderer cannot set.",
  },

  "lint/duplicate-id": {
    section: "Ids and references",
    description: "An id that is used twice or reserved.",
  },
  "lint/duplicate-match": {
    spec: "matching",
    section: "Contract",
    description: "Two pairs have the same prompt or the same answer.",
  },
  "lint/figure-file": {
    section: "Figures",
    description:
      "A figure has the wrong format, an SVG refers to another file, or JPEG metadata cannot be removed.",
  },
  "lint/gap-in-axis-label": {
    spec: "lab",
    section: "Requirements",
    description: "A graph axis label contains a gap.",
  },
  "lint/gap-in-choice": {
    spec: "lab",
    section: "Requirements",
    description: "A choice or true/false field contains a gap.",
  },
  "lint/gap-in-matching": {
    spec: "matching",
    section: "Contract",
    description: "A matching field contains a gap.",
  },
  "lint/gap-in-plot": {
    spec: "plots",
    section: "Contract",
    description: "A plot label contains a gap.",
  },
  "lint/gap-in-side-caption": {
    section: "Gaps",
    description: "A gap in the caption of a side block's figure.",
  },
  "lint/gap-in-solution": {
    section: "Part fields (`part:` item)",
    description: "A gap in a solution, a result, hints or mistakes.",
  },
  "lint/gap-in-string": {
    section: "Text classes",
    description: "A gap in a field that is printed as written.",
  },
  "lint/gap-in-table-head": {
    section: "Blocks",
    description: "A gap in a table's head.",
  },
  "lint/gap-in-table-label": {
    spec: "tables",
    section: "Contract",
    description: "A fill-in table label contains a gap.",
  },
  "lint/gap-in-wordbank": {
    spec: "wordbank",
    section: "Contract",
    description: "A word bank entry contains a gap.",
  },
  "lint/gap-outside-problem": {
    section: "Gaps",
    description: "A gap in the document's `lead` or `given` values.",
  },
  "lint/missing-file": {
    section: "Blocks",
    description:
      "A figure file that does not exist or lies outside the content root.",
  },
  "lint/missing-key-entry": {
    spec: "key-coverage",
    section: "Decisions",
    description: "With `--require-key`, a part has no answer key entry.",
  },
  "lint/missing-solution": {
    section: "Part fields (`part:` item)",
    description:
      "A part has no solution, gap or field that supplies an answer.",
  },
  "lint/sentinel": {
    section: "Figures",
    description:
      "A styled SVG with a colour or a font family that is no sentinel.",
  },
  "lint/subject-folder": {
    section: "Config",
    description: "A document in the folder of another subject.",
  },
  "lint/subject-name": {
    section: "Document fields",
    description: "A subject without a name in the document's language.",
  },
  "lint/unknown-reference": {
    section: "Ids and references",
    description: "A reference to an id that names no target.",
  },
  "lint/unknown-subject": {
    section: "Document fields",
    description: "A subject that the config does not list.",
  },

  "theme/extends-cycle": {
    spec: "lab",
    section: "Requirements",
    description:
      "The chain of themes in `extends` returns to a theme it has already loaded.",
  },
  "theme/missing-field": {
    section: "Theme",
    description: "The theme lacks a token.",
  },
  "theme/not-found": {
    section: "Theme",
    description:
      "A theme in the chain cannot be found or lies outside the allowed folders.",
  },
  "theme/print-safety": {
    section: "Default theme",
    description:
      "A theme setting can make the print hard to read. An allowed finding is a note.",
  },
  "theme/syntax": {
    section: "Theme",
    description: "The theme's `tokens.json` is not valid JSON.",
  },
  "theme/unknown-key": {
    section: "Theme",
    description: "The theme sets a token that does not exist.",
  },
  "theme/unknown-placeholder": {
    section: "Default theme",
    description: "A token template with a placeholder that does not exist.",
  },
  "theme/wrong-type": {
    section: "Theme",
    description: "A token value of the wrong type or form.",
  },

  "locale/missing-field": {
    section: "Locales",
    description: "A shipped locale lacks a string.",
  },
  "locale/unknown-key": {
    section: "Locales",
    description: "A shipped locale holds a string that does not exist.",
  },
  "locale/unknown-placeholder": {
    section: "Default theme",
    description: "A locale string with a placeholder that does not exist.",
  },
  "locale/wrong-type": {
    section: "Locales",
    description: "A shipped locale holds a value of the wrong type or form.",
  },

  "render/figure-file": {
    section: "Figures",
    description: "Typst cannot read a figure file.",
  },
  "render/missing-font": {
    section: "CLI",
    description:
      "A required font is missing or the selected math font lacks an OpenType MATH table.",
  },
  "render/missing-package": {
    section: "Math",
    description: "The vendored Typst package that sets formulas is missing.",
  },
  "render/revision": {
    section: "Revision stamp",
    description:
      "Only one of the two revision variables is set, or the date is not valid.",
  },

  "layout/oversize": {
    section: "Page breaking",
    description:
      "An element is too wide or tall for the space available on the page.",
  },
  "layout/page-budget": {
    spec: "build-report",
    section: "Decisions",
    description: "A variant has more pages than its `max_pages` limit.",
  },

  "typst/error": {
    section: "Render pipeline",
    description: "Typst failed.",
  },
  "typst/warning": {
    section: "Render pipeline",
    description: "Typst printed a warning.",
  },

  "runner/checksum": {
    section: "Decisions",
    description:
      "The Typst release file does not match its pinned SHA-256, or a file of an installed copy is missing or damaged.",
  },
  "runner/download": {
    section: "Decisions",
    description: "Typst could not be downloaded.",
  },
  "runner/exec": {
    section: "Decisions",
    description: "The installed Typst could not be started, or was stopped.",
  },
  "runner/extract": {
    section: "Decisions",
    description: "The downloaded Typst could not be unpacked.",
  },
  "runner/platform": {
    section: "Decisions",
    description: "No Typst is pinned for this platform.",
  },
  "runner/toolchain": {
    section: "Decisions",
    description:
      "The pin in `toolchain.json` is broken, or the installed Typst does not match it.",
  },

  "build/busy": {
    section: "Build and handout folders",
    description:
      "Another command holds the content root’s build lock, or a lock remains from a previous run.",
  },
  "build/cleanup-skipped": {
    spec: "build-report",
    section: "Decisions",
    description:
      "A symbolic link at `build/` prevented cleanup after a content error. Earlier files may remain.",
  },
  "build/lock": {
    section: "Build and handout folders",
    description: "The build lock could not be created.",
  },
  "build/output-names": {
    spec: "build-report",
    section: "Decisions",
    description:
      "Sheetsmith could not update a build output or the record of its file names.",
  },

  "handout/exists": {
    section: "Build and handout folders",
    description: "The path given with `--out` already exists.",
  },
  "handout/folder": {
    section: "Build and handout folders",
    description:
      "The handout destination is unsafe or its parent folder is missing.",
  },
  "handout/write": {
    section: "Build and handout folders",
    description: "Sheetsmith could not write the handout.",
  },

  "inspect/unreadable": {
    section: "CLI",
    description:
      "The file is missing, is not a complete PDF or needs a password.",
  },

  "list/invalid-document": {
    spec: "list",
    section: "Decisions",
    description:
      "A worksheet failed validation. Run `check` on its slug for details that may include answers.",
  },

  "update/checkout": {
    spec: "install",
    section: "Rules",
    description: "`update` requires a copy installed with `install.sh`.",
  },

  "upgrade/linked-config": {
    section: "Upgrading a project",
    description: "The config to upgrade is a symbolic link.",
  },
  "upgrade/newer-pin": {
    section: "Upgrading a project",
    description: "The config pins a newer version than the one that runs.",
  },
  "upgrade/write-failed": {
    section: "Upgrading a project",
    description: "Sheetsmith could not update the config.",
  },

  "new/exists": {
    spec: "authoring",
    section: "Rules",
    description: "The destination worksheet folder already exists.",
  },
  "new/from-figure": {
    spec: "authoring",
    section: "Copying a worksheet",
    description:
      "An image cannot be copied or its path depends on the original worksheet folder.",
  },
  "new/from-file": {
    spec: "authoring",
    section: "Copying a worksheet",
    description:
      "`--from` does not point to a worksheet’s `document.yaml` in a content root.",
  },
  "new/from-language": {
    spec: "authoring",
    section: "Copying a worksheet",
    description: "Copying the worksheet would change its inherited language.",
  },
  "new/from-subject": {
    spec: "authoring",
    section: "Copying a worksheet",
    description:
      "The target subject differs from that of the source worksheet.",
  },
  "new/nested-root": {
    spec: "authoring",
    section: "Decisions",
    description: "The proposed content root is inside an existing one.",
  },
  "new/no-starter": {
    spec: "authoring",
    section: "Decisions",
    description: "There is no starter for the configured language.",
  },
  "new/not-a-folder": {
    spec: "authoring",
    section: "Rules",
    description:
      "A required folder is a file, a broken link or a link where a real folder is required.",
  },
  "new/not-empty": {
    spec: "authoring",
    section: "Decisions",
    description:
      "Files in the destination conflict with creating a content root there.",
  },
  "new/title": {
    spec: "authoring",
    section: "Rules",
    description: "The proposed worksheet title is invalid.",
  },
  "new/tool-folder": {
    spec: "authoring",
    section: "Decisions",
    description:
      "The proposed content root belongs to the Sheetsmith installation.",
  },
  "new/write-failed": {
    spec: "authoring",
    section: "Rules",
    description: "Sheetsmith could not create the worksheet or its files.",
  },
} as const satisfies Readonly<Record<`${string}/${string}`, ErrorCodeEntry>>;

/** `<area>/<name>`, such as `yaml/syntax` or `config/unknown-key`. */
export type ErrorCode = keyof typeof errorCodes;
