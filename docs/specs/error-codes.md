# Error codes

<!-- Generated from src/error-codes.ts by `just error-codes`: edit the registry, not this file. -->

Every code `sheetsmith` can report, by area, with the section of the [spec](core.md) whose rule it enforces. How a
code is added is in the spec's section [Error codes](core.md#error-codes).

## yaml

| Code | What is wrong | Spec |
| --- | --- | --- |
| `yaml/anchor-or-tag` | An anchor, an alias or a tag. | [YAML conventions](core.md#yaml-conventions) |
| `yaml/comment-after-text` | A comment after a plain scalar on the same line. | [YAML conventions](core.md#yaml-conventions) |
| `yaml/control-character` | A control character other than a line feed, or a tab outside a block scalar. | [YAML conventions](core.md#yaml-conventions) |
| `yaml/double-quoted-backslash` | A backslash or `$` in a double-quoted scalar. | [YAML conventions](core.md#yaml-conventions) |
| `yaml/syntax` | The file is not valid YAML, or not valid UTF-8. | [YAML conventions](core.md#yaml-conventions) |
| `yaml/unreadable` | The file cannot be read. | [YAML conventions](core.md#yaml-conventions) |

## config

| Code | What is wrong | Spec |
| --- | --- | --- |
| `config/duplicate-slug` | Two documents share a slug. | [Config](core.md#config) |
| `config/duplicate-suffix` | Two variants share a file name suffix. | [Config](core.md#config) |
| `config/missing-document` | A file or folder below `documents/` that would never build. | [Config](core.md#config) |
| `config/missing-field` | The config lacks a required key. | [Config](core.md#config) |
| `config/not-found` | No content root: no `sheetsmith.config.yaml` was found. | [Config](core.md#config) |
| `config/tool-version` | The config pins another version of Sheetsmith. | [Config](core.md#config) |
| `config/unknown-key` | The config holds a key that does not exist. | [Config](core.md#config) |
| `config/unknown-slug` | No document has the slug given on the command line. | [CLI](core.md#cli) |
| `config/wrong-type` | A config value of the wrong type or form. | [Config](core.md#config) |

## schema

| Code | What is wrong | Spec |
| --- | --- | --- |
| `schema/column-count` | A table's row, `align` or `widths` has another number of entries than its head. | [Blocks](core.md#blocks) |
| `schema/misplaced-fill` | A field of size `fill` that is not the last field of its part. | [Work fields](core.md#work-fields) |
| `schema/missing-field` | A required key is missing. | [Document format](core.md#document-format) |
| `schema/not-in-this-slice` | A key that a later version adds. | [Requirements](core.md#requirements) |
| `schema/problems-and-items` | A document with both `problems` and `items`. | [Document fields](core.md#document-fields) |
| `schema/several-types` | An item or a work field with more than one type key. | [Work fields](core.md#work-fields) |
| `schema/unknown-key` | A key that does not exist. | [Document format](core.md#document-format) |
| `schema/widths-and-transpose` | A transposed table with `widths`. | [Blocks](core.md#blocks) |
| `schema/wrong-type` | A value of the wrong type or form. | [Document format](core.md#document-format) |

## text

| Code | What is wrong | Spec |
| --- | --- | --- |
| `text/backslash` | A backslash that escapes nothing. | [Grammar (closed)](core.md#grammar-closed) |
| `text/blockquote` | A Markdown block quote. | [Grammar (closed)](core.md#grammar-closed) |
| `text/code-block` | A fenced code block. | [Grammar (closed)](core.md#grammar-closed) |
| `text/empty` | A text, a list item, a formula or inline code of only whitespace, a gap without an answer, or a link or strong text without content. | [Grammar (closed)](core.md#grammar-closed) |
| `text/folded-scalar` | A line break that YAML folds away, so the line would not print as written. | [Grammar (closed)](core.md#grammar-closed) |
| `text/gap-answer` | A gap or a `$` in the answer of a text gap. | [Gaps](core.md#gaps) |
| `text/gap-in-math` | A text gap inside a formula. | [Gaps](core.md#gaps) |
| `text/gap-option` | A text gap with an option that does not exist. | [Gaps](core.md#gaps) |
| `text/gap-width` | A text gap with a width that is no size class and no length. | [Gaps](core.md#gaps) |
| `text/heading` | A Markdown heading. | [Grammar (closed)](core.md#grammar-closed) |
| `text/html` | An HTML tag. | [Grammar (closed)](core.md#grammar-closed) |
| `text/image` | A Markdown image. | [Grammar (closed)](core.md#grammar-closed) |
| `text/inside-link` | A link, a reference or a gap in the text of a link. | [Grammar (closed)](core.md#grammar-closed) |
| `text/line-in-code` | A line inside inline code that would start a block. | [Grammar (closed)](core.md#grammar-closed) |
| `text/line-in-math` | A line inside a formula that would start a block. | [Grammar (closed)](core.md#grammar-closed) |
| `text/link-definition` | A Markdown link definition. | [Grammar (closed)](core.md#grammar-closed) |
| `text/link-url` | A link whose address is not an https address. | [Grammar (closed)](core.md#grammar-closed) |
| `text/list-marker` | A list marker other than `-` or `1.`. | [Grammar (closed)](core.md#grammar-closed) |
| `text/list-number` | An ordered list that is not numbered 1, 2, 3. | [Grammar (closed)](core.md#grammar-closed) |
| `text/misplaced-display-math` | `$$` inside a line of text. | [Grammar (closed)](core.md#grammar-closed) |
| `text/nested-list` | An indented list item. | [Grammar (closed)](core.md#grammar-closed) |
| `text/not-inline` | A second paragraph, a list or display math in a field of one paragraph. | [Text classes](core.md#text-classes) |
| `text/parameter` | `[[…]]`, which is reserved for parameters. | [Decisions](core.md#decisions) |
| `text/raw-typst` | Raw Typst. | [Grammar (closed)](core.md#grammar-closed) |
| `text/reference` | A reference whose target does not have the form of an id. | [Ids and references](core.md#ids-and-references) |
| `text/table` | A Markdown table. | [Grammar (closed)](core.md#grammar-closed) |
| `text/thematic-break` | A horizontal rule. | [Grammar (closed)](core.md#grammar-closed) |
| `text/unclosed` | A delimiter, a gap, a reference or a link that is never closed. | [Grammar (closed)](core.md#grammar-closed) |
| `text/unclosed-display-math` | Display math that is never closed. | [Grammar (closed)](core.md#grammar-closed) |
| `text/underscore` | An underscore at the start of a word, which is Markdown emphasis. | [Grammar (closed)](core.md#grammar-closed) |
| `text/unpaired-dollar` | A `$` without its partner. | [Grammar (closed)](core.md#grammar-closed) |

## math

| Code | What is wrong | Spec |
| --- | --- | --- |
| `math/comment` | A LaTeX comment in a formula. | [Math](core.md#math) |
| `math/decimal-comma` | A comma between two digits in a language with a decimal comma. | [Math](core.md#math) |
| `math/gap-answer` | A math gap without an answer, or with another gap in it. | [Gaps](core.md#gaps) |
| `math/gap-width` | A math gap whose width is `line`, or no size class and no length. | [Gaps](core.md#gaps) |
| `math/katex` | KaTeX in strict mode rejects the formula. | [Math](core.md#math) |
| `math/macro-definition` | A formula that defines a macro. | [Math](core.md#math) |
| `math/num` | A `\num` whose argument is not a decimal number. | [Math](core.md#math) |
| `math/style` | A formula that sets a colour or a font size. | [Rules of the arc](core.md#rules-of-the-arc) |
| `math/text` | A text argument in a formula that holds more than plain text. | [Math](core.md#math) |
| `math/unsupported` | A command or an environment that the print renderer cannot set. | [Math](core.md#math) |

## lint

| Code | What is wrong | Spec |
| --- | --- | --- |
| `lint/duplicate-id` | An id that is used twice or reserved. | [Ids and references](core.md#ids-and-references) |
| `lint/figure-file` | A figure file whose content is not what its extension names, or an SVG that refers to another file. | [Blocks](core.md#blocks) |
| `lint/gap-in-side-caption` | A gap in the caption of a side block's figure. | [Gaps](core.md#gaps) |
| `lint/gap-in-solution` | A gap in a solution, a result, hints or mistakes. | [Part fields (`part:` item)](core.md#part-fields-part-item) |
| `lint/gap-in-string` | A gap in a field that is printed as written. | [Text classes](core.md#text-classes) |
| `lint/gap-in-table-head` | A gap in a table's head. | [Blocks](core.md#blocks) |
| `lint/gap-outside-problem` | A gap in the document's `lead` or `given` values. | [Gaps](core.md#gaps) |
| `lint/missing-file` | A figure file that does not exist or lies outside the content root. | [Blocks](core.md#blocks) |
| `lint/missing-solution` | A part with neither a solution nor a gap. | [Part fields (`part:` item)](core.md#part-fields-part-item) |
| `lint/sentinel` | A styled SVG with a colour or a font family that is no sentinel. | [Figures](core.md#figures) |
| `lint/subject-folder` | A document in the folder of another subject. | [Config](core.md#config) |
| `lint/subject-name` | A subject without a name in the document's language. | [Document fields](core.md#document-fields) |
| `lint/unknown-reference` | A reference to an id that names no target. | [Ids and references](core.md#ids-and-references) |
| `lint/unknown-subject` | A subject that the config does not list. | [Document fields](core.md#document-fields) |

## theme

| Code | What is wrong | Spec |
| --- | --- | --- |
| `theme/missing-field` | The theme lacks a token. | [Theme](core.md#theme) |
| `theme/not-found` | The config names a theme that does not exist. | [Theme](core.md#theme) |
| `theme/syntax` | The theme's `tokens.json` is not valid JSON. | [Theme](core.md#theme) |
| `theme/unknown-key` | The theme sets a token that does not exist. | [Theme](core.md#theme) |
| `theme/unknown-placeholder` | A token template with a placeholder that does not exist. | [Default theme](core.md#default-theme) |
| `theme/wrong-type` | A token value of the wrong type or form. | [Theme](core.md#theme) |

## locale

| Code | What is wrong | Spec |
| --- | --- | --- |
| `locale/missing-field` | A shipped locale lacks a string. | [Locales](core.md#locales) |
| `locale/unknown-key` | A shipped locale holds a string that does not exist. | [Locales](core.md#locales) |
| `locale/unknown-placeholder` | A locale string with a placeholder that does not exist. | [Default theme](core.md#default-theme) |
| `locale/wrong-type` | A shipped locale holds a value of the wrong type or form. | [Locales](core.md#locales) |

## render

| Code | What is wrong | Spec |
| --- | --- | --- |
| `render/figure-file` | Typst cannot read a figure file. | [Figures](core.md#figures) |
| `render/missing-font` | The theme's `fonts/` lacks a font that the document needs. | [CLI](core.md#cli) |
| `render/missing-package` | The vendored Typst package that sets formulas is missing. | [Math](core.md#math) |
| `render/not-implemented` | An element that this version checks but cannot draw yet. | [Requirements](core.md#requirements) |
| `render/revision` | Only one of the two revision variables is set, or the date is not valid. | [Revision stamp](core.md#revision-stamp) |

## layout

| Code | What is wrong | Spec |
| --- | --- | --- |
| `layout/oversize` | A unit taller than a page, or a gap or a table column that does not fit its place. | [Page breaking](core.md#page-breaking) |

## typst

| Code | What is wrong | Spec |
| --- | --- | --- |
| `typst/error` | Typst failed. | [Render pipeline](core.md#render-pipeline) |
| `typst/warning` | Typst printed a warning. | [Render pipeline](core.md#render-pipeline) |

## runner

| Code | What is wrong | Spec |
| --- | --- | --- |
| `runner/checksum` | The Typst release file does not match its pinned SHA-256. | [Decisions](core.md#decisions) |
| `runner/download` | Typst could not be downloaded. | [Decisions](core.md#decisions) |
| `runner/exec` | The installed Typst could not be started, or was stopped. | [Decisions](core.md#decisions) |
| `runner/extract` | The downloaded Typst could not be unpacked. | [Decisions](core.md#decisions) |
| `runner/platform` | No Typst is pinned for this platform. | [Decisions](core.md#decisions) |
| `runner/toolchain` | The pin in `toolchain.json` is broken, or the installed Typst does not match it. | [Decisions](core.md#decisions) |
