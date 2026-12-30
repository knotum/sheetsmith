# Error codes

<!-- Regenerate this page from src/error-codes.ts with `just error-codes`. -->

A code starts the message or follows the file name, line and column.
Read the hint below it for a fix that fits your worksheet.
See [commands and output](commands.md#check-content) for how to read a report
and [handout errors](handout.md#when-it-fails) for help sharing student copies.
The last column links to the relevant specification.

[yaml](#yaml) · [config](#config) · [schema](#schema) · [text](#text) · [math](#math) · [lint](#lint) · [theme](#theme) · [locale](#locale) · [render](#render) · [layout](#layout) · [typst](#typst) · [runner](#runner) · [build](#build) · [handout](#handout) · [inspect](#inspect) · [list](#list) · [update](#update) · [upgrade](#upgrade) · [new](#new)

## yaml

| Code | What is wrong | Spec |
| --- | --- | --- |
| `yaml/anchor-or-tag` | An anchor, an alias or a tag. | [YAML conventions](../specs/core.md#yaml-conventions) |
| `yaml/comment-after-text` | A comment after a plain scalar on the same line. | [YAML conventions](../specs/core.md#yaml-conventions) |
| `yaml/control-character` | A control character other than a line feed, or a tab outside a block scalar. | [YAML conventions](../specs/core.md#yaml-conventions) |
| `yaml/double-quoted-backslash` | A backslash or `$` in a double-quoted scalar. | [YAML conventions](../specs/core.md#yaml-conventions) |
| `yaml/syntax` | The file is not valid YAML, or not valid UTF-8. | [YAML conventions](../specs/core.md#yaml-conventions) |
| `yaml/unreadable` | The file cannot be read. | [YAML conventions](../specs/core.md#yaml-conventions) |

## config

| Code | What is wrong | Spec |
| --- | --- | --- |
| `config/duplicate-slug` | Two documents share a slug. | [Config](../specs/core.md#config) |
| `config/duplicate-suffix` | Two file name suffixes are identical when case is ignored. | [Config](../specs/core.md#config) |
| `config/missing-document` | A file or folder below `documents/` that would never build. | [Config](../specs/core.md#config) |
| `config/missing-field` | The config lacks a required key. | [Config](../specs/core.md#config) |
| `config/not-found` | No content root: no `sheetsmith.config.yaml` was found. | [Config](../specs/core.md#config) |
| `config/tool-version` | The config pins another version of Sheetsmith. | [Config](../specs/core.md#config) |
| `config/unknown-key` | The config holds a key that does not exist. | [Config](../specs/core.md#config) |
| `config/unknown-slug` | No document has the slug given on the command line. | [CLI](../specs/core.md#cli) |
| `config/wrong-type` | A config value of the wrong type or form. | [Config](../specs/core.md#config) |

## schema

| Code | What is wrong | Spec |
| --- | --- | --- |
| `schema/column-count` | A table's row, `align` or `widths` has another number of entries than its head. | [Blocks](../specs/core.md#blocks) |
| `schema/listing-too-long` | A code listing has more lines than a single listing allows. | [listings · Contract](../specs/listings.md#contract) |
| `schema/misplaced-fill` | A `fill` field sits inside a side block or before another field in its part. | [Work fields](../specs/core.md#work-fields) |
| `schema/missing-field` | A required key is missing. | [Document format](../specs/core.md#document-format) |
| `schema/not-in-this-slice` | A key or value reserved for a later version, such as `ruling: mm`. | [Requirements](../specs/core.md#requirements) |
| `schema/outside-plot` | A point is outside the axes, or a line has no visible segment in the plot. | [plots · Contract](../specs/plots.md#contract) |
| `schema/plot-axis` | An axis runs backwards, has zero length, has too many steps or ends between steps. | [plots · Contract](../specs/plots.md#contract) |
| `schema/plot-expression` | The function uses an unsupported expression or needs too many samples to draw. | [plots · Function grammar](../specs/plots.md#function-grammar) |
| `schema/problems-and-items` | A document with both `problems` and `items`. | [Document fields](../specs/core.md#document-fields) |
| `schema/several-types` | A single item, work field, figure or plot line has more than one type key. | [Work fields](../specs/core.md#work-fields) |
| `schema/starter-too-long` | The starter has more lines than the code field has rows. | [lab · Requirements](../specs/lab.md#requirements) |
| `schema/unknown-key` | A key that does not exist. | [Document format](../specs/core.md#document-format) |
| `schema/widths-and-transpose` | A transposed table with `widths`. | [Blocks](../specs/core.md#blocks) |
| `schema/wrong-type` | A value of the wrong type or form. | [Document format](../specs/core.md#document-format) |

## text

| Code | What is wrong | Spec |
| --- | --- | --- |
| `text/backslash` | A backslash that escapes nothing. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/blockquote` | A Markdown block quote. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/code-block` | A fenced code block. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/empty` | A text, a list item, a formula or inline code of only whitespace, a gap without an answer, or a link or strong text without content. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/folded-scalar` | A line break that YAML folds away, so the line would not print as written. | [YAML conventions](../specs/core.md#yaml-conventions) |
| `text/gap-answer` | A gap or a `$` in the answer of a text gap. | [Gaps](../specs/core.md#gaps) |
| `text/gap-in-code` | A gap in inline code would print its answer. | [listings · Contract](../specs/listings.md#contract) |
| `text/gap-in-math` | A text gap inside a formula. | [Gaps](../specs/core.md#gaps) |
| `text/gap-option` | A text gap with an option that does not exist. | [Gaps](../specs/core.md#gaps) |
| `text/gap-width` | A text gap with a width that is no size class and no length. | [Gaps](../specs/core.md#gaps) |
| `text/heading` | A Markdown heading. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/html` | An HTML tag. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/image` | A Markdown image. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/inside-link` | A link, a reference or a gap in the text of a link. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/line-in-code` | A line inside inline code that would start a block. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/line-in-math` | A line inside a formula that would start a block. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/link-definition` | A Markdown link definition. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/link-url` | A link whose address is not an https address. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/list-marker` | A list marker other than `-` or `1.`. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/list-number` | An ordered list that is not numbered 1, 2, 3. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/misplaced-display-math` | `$$` inside a line of text. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/nested-list` | An indented list item. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/not-inline` | A second paragraph, a list or display math in a field of one paragraph. | [Text classes](../specs/core.md#text-classes) |
| `text/parameter` | `[[…]]`, which is reserved for parameters. | [Decisions](../specs/core.md#decisions) |
| `text/raw-typst` | Raw Typst. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/reference` | A reference whose target does not have the form of an id. | [Ids and references](../specs/core.md#ids-and-references) |
| `text/table` | A Markdown table. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/thematic-break` | A horizontal rule. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/unclosed` | A delimiter, a gap, a reference or a link that is never closed. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/unclosed-display-math` | Display math that is never closed. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/underscore` | An underscore at the start of a word, which is Markdown emphasis. | [Grammar (closed)](../specs/core.md#grammar-closed) |
| `text/unpaired-dollar` | A `$` without its partner. | [Grammar (closed)](../specs/core.md#grammar-closed) |

## math

| Code | What is wrong | Spec |
| --- | --- | --- |
| `math/comment` | A LaTeX comment in a formula. | [Math](../specs/core.md#math) |
| `math/decimal-comma` | A comma between two digits in a language with a decimal comma. | [Math](../specs/core.md#math) |
| `math/gap-answer` | A math gap without an answer, or with another gap in it. | [Gaps](../specs/core.md#gaps) |
| `math/gap-width` | A math gap whose width is `line`, or no size class and no length. | [Gaps](../specs/core.md#gaps) |
| `math/katex` | KaTeX in strict mode rejects the formula. | [Math](../specs/core.md#math) |
| `math/macro-definition` | A formula that defines a macro. | [Math](../specs/core.md#math) |
| `math/num` | A `\num` whose argument is not a decimal number. | [Math](../specs/core.md#math) |
| `math/style` | A formula that sets a colour or a font size. | [Rules of the arc](../specs/core.md#rules-of-the-arc) |
| `math/text` | A text argument in a formula that holds more than plain text. | [Math](../specs/core.md#math) |
| `math/unsupported` | A command, environment, delimiter or argument that the print renderer cannot set. | [Math](../specs/core.md#math) |

## lint

| Code | What is wrong | Spec |
| --- | --- | --- |
| `lint/duplicate-id` | An id that is used twice or reserved. | [Ids and references](../specs/core.md#ids-and-references) |
| `lint/duplicate-match` | Two pairs have the same prompt or the same answer. | [matching · Contract](../specs/matching.md#contract) |
| `lint/figure-file` | A figure has the wrong format, an SVG refers to another file, or JPEG metadata cannot be removed. | [Figures](../specs/core.md#figures) |
| `lint/gap-in-axis-label` | A graph axis label contains a gap. | [lab · Requirements](../specs/lab.md#requirements) |
| `lint/gap-in-choice` | A choice or true/false field contains a gap. | [lab · Requirements](../specs/lab.md#requirements) |
| `lint/gap-in-matching` | A matching field contains a gap. | [matching · Contract](../specs/matching.md#contract) |
| `lint/gap-in-plot` | A plot label contains a gap. | [plots · Contract](../specs/plots.md#contract) |
| `lint/gap-in-side-caption` | A gap in the caption of a side block's figure. | [Gaps](../specs/core.md#gaps) |
| `lint/gap-in-solution` | A gap in a solution, a result, hints or mistakes. | [Part fields (`part:` item)](../specs/core.md#part-fields-part-item) |
| `lint/gap-in-string` | A gap in a field that is printed as written. | [Text classes](../specs/core.md#text-classes) |
| `lint/gap-in-table-head` | A gap in a table's head. | [Blocks](../specs/core.md#blocks) |
| `lint/gap-in-table-label` | A fill-in table label contains a gap. | [tables · Contract](../specs/tables.md#contract) |
| `lint/gap-in-wordbank` | A word bank entry contains a gap. | [wordbank · Contract](../specs/wordbank.md#contract) |
| `lint/gap-outside-problem` | A gap in the document's `lead` or `given` values. | [Gaps](../specs/core.md#gaps) |
| `lint/missing-file` | A figure file that does not exist or lies outside the content root. | [Blocks](../specs/core.md#blocks) |
| `lint/missing-key-entry` | With `--require-key`, a part has no answer key entry. | [key-coverage · Decisions](../specs/key-coverage.md#decisions) |
| `lint/missing-solution` | A part has no solution, gap or field that supplies an answer. | [Part fields (`part:` item)](../specs/core.md#part-fields-part-item) |
| `lint/sentinel` | A styled SVG with a colour or a font family that is no sentinel. | [Figures](../specs/core.md#figures) |
| `lint/subject-folder` | A document in the folder of another subject. | [Config](../specs/core.md#config) |
| `lint/subject-name` | A subject without a name in the document's language. | [Document fields](../specs/core.md#document-fields) |
| `lint/unknown-reference` | A reference to an id that names no target. | [Ids and references](../specs/core.md#ids-and-references) |
| `lint/unknown-subject` | A subject that the config does not list. | [Document fields](../specs/core.md#document-fields) |

## theme

| Code | What is wrong | Spec |
| --- | --- | --- |
| `theme/extends-cycle` | The chain of themes in `extends` returns to a theme it has already loaded. | [lab · Requirements](../specs/lab.md#requirements) |
| `theme/missing-field` | The theme lacks a token. | [Theme](../specs/core.md#theme) |
| `theme/not-found` | A theme in the chain cannot be found or lies outside the allowed folders. | [Theme](../specs/core.md#theme) |
| `theme/print-safety` | A theme setting can make the print hard to read. An allowed finding is a note. | [Default theme](../specs/core.md#default-theme) |
| `theme/syntax` | The theme's `tokens.json` is not valid JSON. | [Theme](../specs/core.md#theme) |
| `theme/unknown-key` | The theme sets a token that does not exist. | [Theme](../specs/core.md#theme) |
| `theme/unknown-placeholder` | A token template with a placeholder that does not exist. | [Default theme](../specs/core.md#default-theme) |
| `theme/wrong-type` | A token value of the wrong type or form. | [Theme](../specs/core.md#theme) |

## locale

| Code | What is wrong | Spec |
| --- | --- | --- |
| `locale/missing-field` | A shipped locale lacks a string. | [Locales](../specs/core.md#locales) |
| `locale/unknown-key` | A shipped locale holds a string that does not exist. | [Locales](../specs/core.md#locales) |
| `locale/unknown-placeholder` | A locale string with a placeholder that does not exist. | [Default theme](../specs/core.md#default-theme) |
| `locale/wrong-type` | A shipped locale holds a value of the wrong type or form. | [Locales](../specs/core.md#locales) |

## render

| Code | What is wrong | Spec |
| --- | --- | --- |
| `render/figure-file` | Typst cannot read a figure file. | [Figures](../specs/core.md#figures) |
| `render/missing-font` | A required font is missing or the selected math font lacks an OpenType MATH table. | [CLI](../specs/core.md#cli) |
| `render/missing-package` | The vendored Typst package that sets formulas is missing. | [Math](../specs/core.md#math) |
| `render/revision` | Only one of the two revision variables is set, or the date is not valid. | [Revision stamp](../specs/core.md#revision-stamp) |

## layout

| Code | What is wrong | Spec |
| --- | --- | --- |
| `layout/oversize` | An element is too wide or tall for the space available on the page. | [Page breaking](../specs/core.md#page-breaking) |
| `layout/page-budget` | A variant has more pages than its `max_pages` limit. | [build-report · Decisions](../specs/build-report.md#decisions) |

## typst

| Code | What is wrong | Spec |
| --- | --- | --- |
| `typst/error` | Typst failed. | [Render pipeline](../specs/core.md#render-pipeline) |
| `typst/warning` | Typst printed a warning. | [Render pipeline](../specs/core.md#render-pipeline) |

## runner

| Code | What is wrong | Spec |
| --- | --- | --- |
| `runner/checksum` | The Typst release file does not match its pinned SHA-256, or a file of an installed copy is missing or damaged. | [Decisions](../specs/core.md#decisions) |
| `runner/download` | Typst could not be downloaded. | [Decisions](../specs/core.md#decisions) |
| `runner/exec` | The installed Typst could not be started, or was stopped. | [Decisions](../specs/core.md#decisions) |
| `runner/extract` | The downloaded Typst could not be unpacked. | [Decisions](../specs/core.md#decisions) |
| `runner/platform` | No Typst is pinned for this platform. | [Decisions](../specs/core.md#decisions) |
| `runner/toolchain` | The pin in `toolchain.json` is broken, or the installed Typst does not match it. | [Decisions](../specs/core.md#decisions) |

## build

| Code | What is wrong | Spec |
| --- | --- | --- |
| `build/busy` | Another command holds the content root’s build lock, or a lock remains from a previous run. | [Build and handout folders](../specs/core.md#build-and-handout-folders) |
| `build/cleanup-skipped` | A symbolic link at `build/` prevented cleanup after a content error. Earlier files may remain. | [build-report · Decisions](../specs/build-report.md#decisions) |
| `build/lock` | The build lock could not be created. | [Build and handout folders](../specs/core.md#build-and-handout-folders) |
| `build/output-names` | Sheetsmith could not update a build output or the record of its file names. | [build-report · Decisions](../specs/build-report.md#decisions) |

## handout

| Code | What is wrong | Spec |
| --- | --- | --- |
| `handout/exists` | The path given with `--out` already exists. | [Build and handout folders](../specs/core.md#build-and-handout-folders) |
| `handout/folder` | The handout destination is unsafe or its parent folder is missing. | [Build and handout folders](../specs/core.md#build-and-handout-folders) |
| `handout/write` | Sheetsmith could not write the handout. | [Build and handout folders](../specs/core.md#build-and-handout-folders) |

## inspect

| Code | What is wrong | Spec |
| --- | --- | --- |
| `inspect/unreadable` | The file is missing, is not a complete PDF or needs a password. | [CLI](../specs/core.md#cli) |

## list

| Code | What is wrong | Spec |
| --- | --- | --- |
| `list/invalid-document` | A worksheet failed validation. Run `check` on its slug for details that may include answers. | [list · Decisions](../specs/list.md#decisions) |

## update

| Code | What is wrong | Spec |
| --- | --- | --- |
| `update/checkout` | `update` requires a copy installed with `install.sh`. | [install · Rules](../specs/install.md#rules) |

## upgrade

| Code | What is wrong | Spec |
| --- | --- | --- |
| `upgrade/linked-config` | The config to upgrade is a symbolic link. | [Upgrading a project](../specs/core.md#upgrading-a-project) |
| `upgrade/newer-pin` | The config pins a newer version than the one that runs. | [Upgrading a project](../specs/core.md#upgrading-a-project) |
| `upgrade/write-failed` | Sheetsmith could not update the config. | [Upgrading a project](../specs/core.md#upgrading-a-project) |

## new

| Code | What is wrong | Spec |
| --- | --- | --- |
| `new/exists` | The destination worksheet folder already exists. | [authoring · Rules](../specs/authoring.md#rules) |
| `new/from-figure` | An image cannot be copied or its path depends on the original worksheet folder. | [authoring · Copying a worksheet](../specs/authoring.md#copying-a-worksheet) |
| `new/from-file` | `--from` does not point to a worksheet’s `document.yaml` in a content root. | [authoring · Copying a worksheet](../specs/authoring.md#copying-a-worksheet) |
| `new/from-language` | Copying the worksheet would change its inherited language. | [authoring · Copying a worksheet](../specs/authoring.md#copying-a-worksheet) |
| `new/from-subject` | The target subject differs from that of the source worksheet. | [authoring · Copying a worksheet](../specs/authoring.md#copying-a-worksheet) |
| `new/nested-root` | The proposed content root is inside an existing one. | [authoring · Decisions](../specs/authoring.md#decisions) |
| `new/no-starter` | There is no starter for the configured language. | [authoring · Decisions](../specs/authoring.md#decisions) |
| `new/not-a-folder` | A required folder is a file, a broken link or a link where a real folder is required. | [authoring · Rules](../specs/authoring.md#rules) |
| `new/not-empty` | Files in the destination conflict with creating a content root there. | [authoring · Decisions](../specs/authoring.md#decisions) |
| `new/title` | The proposed worksheet title is invalid. | [authoring · Rules](../specs/authoring.md#rules) |
| `new/tool-folder` | The proposed content root belongs to the Sheetsmith installation. | [authoring · Decisions](../specs/authoring.md#decisions) |
| `new/write-failed` | Sheetsmith could not create the worksheet or its files. | [authoring · Rules](../specs/authoring.md#rules) |
