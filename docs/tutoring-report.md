# Preparing lessons on sheetsmith-lab

Start with the [fractions lesson](public/first-lesson.md), change one task and print a fresh student copy.
For a new topic, [give an agent the brief](public/agent-guide.md#copy-this-brief). An agent needs a checkout,
an editor and a way to run the CLI and view pages. Sheetsmith itself runs locally and calls no AI service.

This report covers the second lab run through `602a623`, starting after `2e3041a`. The
[first report](lab-report.md) records the earlier work. The [lab amendment](specs/lab.md#second-lab-run)
explains each change to [core](specs/core.md) and how to undo it.
These are results from that run. Page sign-off stays with the maintainer. The
[integration notes](specs/lab.md#integration) explain how the local workflow and permissions
were reconciled with the [project guide](../AGENTS.md).

## Try a lesson

After [setup](../README.md#quickstart), run these from the checkout. Use a fresh folder for this review.

```sh
pnpm sheetsmith list 'mathematik brüche' --root fixtures/content
pnpm sheetsmith new maths/brueche-addieren --from fixtures/content/documents/maths/brueche-addieren/document.yaml --root ../my-sheets
pnpm sheetsmith check brueche-addieren --require-key --root ../my-sheets
pnpm sheetsmith build brueche-addieren --root ../my-sheets --png
```

Look at all four pages in `../my-sheets/build/brueche-addieren/`. In d), compare the total walking time
with the worked fractions and key. To try an edit, change just
[the last exercise](public/first-lesson.md#change-only-exercise-d) in your copy. Recheck and rebuild,
then compare the four pages again.

```sh
pnpm sheetsmith handout brueche-addieren --root ../my-sheets --png
pnpm sheetsmith inspect ../my-sheets/handout/brueche-addieren/brueche-addieren.pdf
```

Use the path that `handout` prints. It creates a new folder for each run and defaults to the writing copy.
**Only give students the checked PDF in that folder.** The source and build folders hold answers. Read the
actual [handout](public/handout.md), including its text, alt texts and metadata. The preview images stay in
the private build folder.

## What I would use in tutoring

| Task | Where to start | What to check |
| --- | --- | --- |
| Prepare tomorrow's lesson | [Find a worksheet](public/commands.md#find-a-worksheet) by topic, then [copy it](public/commands.md#copy-a-worksheet) with the figures it needs | The five [German lessons](../README.md#adapt-a-finished-lesson) each suggest a first edit. Check the licence, language and theme of the copy. |
| Write from a brief | Give each task a stable `id`. Use the [field reference](public/fields.md) and the [build report](public/commands.md#machine-readable-build-report). | Solve every task. A key entry can be incomplete or wrong even when `check --require-key` passes. |
| Change one exercise | [Watch a worksheet](public/commands.md#rebuild-while-you-edit) while editing the prompt, working space, solution and short result together. | Check the diff. A reference, a shared word bank or a graph can make another part depend on the edit. |
| Make a copy easy to read | Inherit the [default theme](public/themes.md#start-from-default) and change only a few tokens. | Look at the actual paper size, legibility in greyscale, handwriting space and every page break. |
| Mark a lesson | Use the key for a quick check and the worked solution for the explanation. | Tables can name answers by row and column. Compare them with the student sheet, especially when labels repeat. |

The most useful additions beyond the original plan were [plots from numbers](public/plots.md), a measured
[one-page overrun](public/commands.md#how-much-is-too-much) and separate handout folders. They address three
recurring tasks in the trials. The tutor can move a point, decide how much space to trim and keep yesterday's
copy when making a correction.

## What the trials showed

All content was synthetic. Separate agents wrote and reviewed the lessons. Authors from two model
families worked from briefs using the user guides, README and CLI help. The five lessons in the README
are in the checkout. The four new lessons on discounts, original prices, triangle area and telling the
time stayed in a local practice folder.

- **Fractions, year 6.** Replacing d) in the guide changed five lines in one task. The result became
  1 hour and 35 minutes (1 7/12 hours). The old handout kept its original 3/4-hour task. With a name
  line, the revised sheet fit on A4. On Letter it was 10.4 mm too tall until the writing spaces were
  adjusted as in the guide. The command-line and config settings for Letter produced identical PDFs.
- **Discounts, year 7.** The first input passed the key check. Its writing copy was 40.3 mm too tall.
  Shorter instructions, two fewer labels and less writing space made all four variants fit in one revision.
  Another agent changed only c) from a 20% discount on 30 euros to 25% on 36 euros. Only that part changed
  in the worksheet. The updated worked solution distinguishes the 9 euros saved from the price of 27 euros.
  A separate theme changed accent and line colours. The previous handout remained byte for byte the same.
  In a fresh copy, we used `watch` to change the same task to 20% off 40 euros.
  The new handout matched the updated preview PDF and the original source stayed unchanged.
- **Finding the original price, year 7.** Each variant of the first draft fit on one A4 page. A follow-up
  changed the last exercise alone. At a final price of 54 euros, changing the discount from 25%
  to 10% changed the original price from 72 euros to 60 euros. A separate print edit kept the euro
  sign beside the amount in b) with a non-breaking space.
- **Triangle area, year 7.** The author drew a labelled SVG, including the altitude and right angle.
  The first writing copy exceeded A4 by 43.3 mm. Moving the first task beside the drawing and trimming
  the image margins left 3.9 mm to lose. One fewer 5 mm row in b) was enough. The drawing and source
  copied together. All four variants fit on one page each.
- **Telling the time in English, year 6.** An agent started with an empty folder and a brief in German.
  It wrote a rule, four pairs to match, an error to explain and a final question about 07:40. A second
  agent changed the time to 12:35. Three lines changed in c), covering the question, explanation and
  short answer. The answer became “twenty-five to one”. The five writing lines and the ID stayed.
  All four PDFs kept the same text up to c), including the matching order. Both handout PDFs matched
  their builds. A later edit to the rule in the practice copy also explains “half past”.
- **The agent guide's spring example.** This was a worked example with the input in the guide.
  Replaying it caught an outdated description of the printed key. Changing only c) to ask for the force
  at 7 cm gave 3.5 N. Requesting 120 mm for the calculation exceeded the limit by 23.4 mm.
  With 95 mm the sheet fit. A reviewer read all 17 pages across the original and the three edits.
- **Editing while watching.** A misspelt `liens` in place of `lines` cleared the stale student PDF and
  image. Correcting it restored them. The diagnostic now suggests the intended key in unambiguous cases.
  Restoring the original line colour restored the earlier output.
- **Moving and renaming.** Swapping two English sentences moved the reference to the house from d)
  to c). The follow-up question no longer names the tense. A copied lens drawing still worked with
  its original folder moved away. After exchanging the file names of the writing copy and the solution,
  even a compact-only build removed obsolete names. The old handout stayed unchanged. Before changing
  [suffixes](public/fields.md#suffixes) on an existing installation, rebuild all four variants with the
  current version so it can remember their names.
- **Starter code.** Two lines of Python under `starter: >` printed as one broken line in both student
  variants. Now the diagnostic points to the second statement. Changing just the marker to
  `starter: |` restored both assignments on separate lines. The `write` copy leaves a third line
  for the student's code.

The quickstart now gives students a rule for estimating the pendulum period, room for the second
explanation and a key entry for the first task. The fractions worksheet carries its MIT licence into a
fresh folder. Reviews corrected the spring energy model, removed a clue from the English instructions,
made room for a German answer and caught internal math commands in the reading order. The resistance
lesson now checks all five measurements, handling 0 V separately. The coil exercise gives each field
its own answer line. We put instructions in the prompt so students still see them on a copy
without writing lines. A false claim for students to challenge and the choices in a word bank still
belong on the student sheet.

## Evidence and limits

- `VITEST_MAX_WORKERS=2 mise exec node@22 -- just check` passed. The run covered formatting,
  lint, types, generated files, 27 documents, 649 logic tests and 172 render tests. No tests failed
  or were skipped in that run. The build used the pinned Typst 0.15.1. Some local runs also emitted
  Node's experimental proxy warning. Typst warnings still fail the build.
- The [leak checks](testing.md#test-contract) cover dedicated examples. Adding a field label's answer
  to a student label caused three failures. Adding answers to the blank form of equations caused ten.
  Putting a gap answer inside inline code caused three. Substituting a worked solution for a student
  PDF in the test fixture caused two, including a check for teacher-only alt text. Adding an answer
  after a sized blank caused three. With the code restored, all 29 leak cases passed. The
  [amendment](specs/lab.md#second-lab-run) records the probes.
- The nine trial lessons passed the stricter key check. Running the same optional
  check over all 27 fixtures reported 13 parts in six other files. `slopes` illustrates the
  [missing entry diagnostic](public/commands.md#require-a-complete-answer-key). `rest`, `walk`, `slit`,
  `ramp` and `sketches` also have parts without a short answer. Review those before teaching from them.
- The final local trial used all nine lessons and a theme with a different accent and line colour.
  Nine calls to `handout` produced 18 student PDFs. Each matched its build, and the 18 teacher PDFs
  stayed separate. Reviewers checked 42 pages and read all 36 inspection reports. No unintended
  answers were found in student text, reading order, alt text, properties or XMP. There were no
  attachments or annotations. This is evidence for these files alone. New sheets still need inspection.
- For the **27 examples in the checkout**, we also read the two A4 student variants with the default
  theme. The 54 inspection reports cover 87 pages. They include four example links and no attachments.
  Comparing them with the questions caught a unit symbol given away above a blank and figures that
  could only be read by sight. The coil now asks for a conversion. The light patterns have countable
  bands or comparable brightness values in their alt texts. In the loop exercise, the text reader lost
  the program's indentation. A new sentence describes it on both student copies.
- In another checkout at `4482049`, the exported YAML, SVG, theme and config reproduced all 36 lesson
  PDFs built at that revision byte for byte. All nine documents and the config used local schemas for
  [editor completion](public/authoring.md#editor-completion). Moving to a different commit can change the
  revision in the footer. On Letter, the writing copies for discounts, original prices, triangles and
  telling the time needed a second page. Trimming writing space in those four and removing the name
  line from the triangle sheet let all 36 variants fit their limits. The triangle solution still split
  just before the last calculation. A shorter explanation and an inline check kept it on one page.
  The nine lessons took 42 pages on A4 and 43 on Letter, counting all four variants. On each
  paper we checked the page sizes and found references to embedded fonts and Unicode maps for all 133 font
  descriptors across the 36 PDFs.
- The render tests for page breaks and credits are longer than their fixes. They check text and positions
  on actual pages, including transposed rows, repeated headings, a ten-page document and a refused footer.
  The CLI cases also have to check which files a failed command leaves behind.
- At `e12eae9`, independent review agents inspected 625 of the 652 PNG pages. The coordinator inspected
  the remaining 27 pages for `slit`, `spring` and `stretch` on A4 with the `_test` theme. We rebuilt all
  27 documents and inspected the 11 changed examples again on both papers and in both themes. For
  the other 16, the text and its position, tagged reading order, alt texts and replacements matched
  the earlier review aside from revision stamps. The table records the 653 pages from that trial.
- The normal build refused five PDFs. To see the affected pages, we raised only their page limits in
  a disposable copy. The checked-in limits stayed in place.

| Theme | Paper | PDFs within budget | Pages inspected including overflows |
| --- | --- | ---: | ---: |
| Default | A4 | 108 of 108 | 159 |
| Default | Letter | 108 of 108 | 162 |
| `_test` | A4 | 106 of 108 | 164 |
| `_test` | Letter | 105 of 108 | 168 |

The wider monospaced test font pushed `lineare-funktionen` in `write` from its two-page limit to three
pages on A4 and four on Letter. `widerstand` in `compact` needed two pages instead of one on both papers.
`brueche-addieren` in `write` needed two instead of one on Letter. After we shortened the wording,
that worksheet fit on one Letter page in both themes with the same writing space.

A theme change calls for another build.
Layouts and the answer key need separate checks. In particular, the German key leaves less space for
credits. The [footer](public/themes.md#footer) now tries to fit them before refusing a page that would cut them off.

After revising `lineare-funktionen` and `widerstand`, we rebuilt both lessons on A4 and Letter with
the `default` and `_test` themes. All 32 PDFs fit the original page limits. In every build, `write` and
`solution` took two pages each. Both `compact` and `key` fit on one page. We inspected all 48 preview pages.

A short table now moves with its caption. In a separate page-break trial, 14 of 136 ordinary and 6 of 48
transposed examples split before the change. None of those split afterwards. This can leave extra white
space. Compared with the earlier review at `f94782a`, the A4 writing copies of both spring pendulum examples
and the German worked solution grew from two to three pages over the course of the edits.

A separate table can still move away from its instruction. In both themes on the A4 `compact` copy of
[`stretch`](../fixtures/content/documents/physics/stretch/document.yaml), task 2 a) ends page 2 and its
table starts page 3. The caption repeats the instruction. I kept this long-table test intact. For a lesson, use
[a table inside the task](public/authoring.md#tables-to-fill-in) or try a page break on that part and check
the new layout. In `slopes`, a shorter label now keeps clear of the line in the wide test font. Check
labels again if you change the fonts.

Use `write` for recording measurements on paper. In [`walk`](../fixtures/content/documents/physics/walk/document.yaml),
the compact tables in problem 2 show one row each. The task now tells students to copy both into a
notebook for the three readings and two counts. It also asks for the resting count before the walk.
Students following the earlier version in order could miss that measurement.
In [`ramp`](../fixtures/content/documents/physics/ramp/document.yaml),
the question refers back to the sketch and asks students to explain their choice.

The one-page limit is a promise to fail if the result is too long. The tool will not silently shorten an
exercise to make it fit. The same applies to text the [layout checks](specs/print.md#limits) can identify
as too wide. Look closely at titles, long running headers and keys, which the checks cover only in part.

## What I would do next

1. **Print and teach a lesson.** Allow about half an hour for a first print review, then try it in a real
   session. Start with `lineare-funktionen` and `widerstand`. Check handwriting space, whether the
   axes and labels survive a grey copy and whether finding a value in the key saves time.
2. **Listen to a tagged worksheet.** Allow one to two hours for a first screen reader and PDF/UA review.
   Check a table, a fraction with a blank, a diagram beside a task and the loop example. The inspection
   report alone cannot tell how a formula or an indented block of code sounds.
3. **Use that evidence to pick the next change.** If the same print issue recurs, keep a small synthetic
   example. A focused layout fix and checks on both papers may take half a day or more. These are planning
   estimates. No physical print, screen reader, external PDF/UA validation or classroom trial took place here.

I would keep publication, a template repository, a migration command and a Python figure library separate.
The local workflow needs none of them. A public export also needs a decision about which files may leave
the content root. Today `handout` is an explicit local selection and ignores `publish`. See the
[remaining scope](specs/lab.md#second-lab-run) for the other differences from phases C and D.
