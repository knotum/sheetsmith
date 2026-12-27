// The Typst package @local/sheetsmith (docs/specs/core.md, Render pipeline): renders the IR of one Sheetsmith
// document in one variant. `sheetsmith build` stages a copy of this directory into the content root's
// build/.sheetsmith/packages/ with a typst.toml that carries the tool's version, and calls `sheet` from build/<slug>/render.typ.
// The entry is not called `document`: that name would shadow Typst's element.
// `layout-report` is what the CLI evaluates after layout to read the layout markers (src/render/layout.ts).
#import "src/sheet.typ": sheet
#import "src/markers.typ": layout-report
