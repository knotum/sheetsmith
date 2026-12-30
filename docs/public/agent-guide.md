# Write a worksheet with an AI agent

Give an agent a brief and get a worksheet you can print, then change one exercise without
touching the others. The steps work just as well by hand.

Sheetsmith has no AI built in. The agent has to run commands, edit files on your computer and look at PNG images.
An agent that cannot run commands and keep files on this computer, such as a chat on a website, does not work.

## Copy this brief

Replace the part below the line with your own request. Leave out names and other personal data.

```text
Write a worksheet with Sheetsmith on this computer. The command is ~/.local/bin/sheetsmith.
Always call it with this full path, inside my worksheet folder ~/my-sheets. Create that folder if it is missing.
If the command is missing, install it for my user account, without sudo:
curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh
Read https://docs.knotum.io/sheetsmith/agent-guide and follow it. If you cannot open that page:
1. Read "new --help", create the worksheet with "new <subject>/<slug>" and replace the sample in its document.yaml.
   Every field is described in ~/.local/share/sheetsmith/<version>/schema/document.v1.json.
2. Put answers only in solution, result, gaps such as {{4 cm}}, correct marks and matching pairs.
   Students can see everything else, also titles and the alt text of a figure.
3. Run "check <slug> --require-key", then "build <slug> --png". Look at every page and solve every task yourself.
4. For the handout, run "handout <slug>", then "inspect" with the PDF it names.
   Compare its text, alt texts and metadata with the answers and tell me what you found.
Show me the pages before you create a handout. Never share build/ or document.yaml, as both hold the answers.
Do not change Sheetsmith itself or my other worksheets. If the name is taken or the version does not match, ask me.
Tell me what you could not check.
---
Slug: physics/spring. Language: English. Year 8, 20 minutes, one A4 page.
Topic: the extension of a spring is proportional to the force.
The student can read tables but mixes up the axes of a graph.
Data: 1 N stretches the spring by 2 cm.
a) Complete a table for 0 to 4 N with two values missing.
b) Plot the values on squared paper.
c) Predict the extension for 5 N and give a reason, on three lines.
I need worked solutions and an answer key with an entry for every task.
```

A good brief names the level, the length, what the student finds hard, the data to use and the
writing space. The agent should state any assumption it makes about the rest.

If the agent works unattended, replace the sentence “Show me the pages …” with: `You may create a local
handout without asking. Do not share it.` Sharing stays with you.

The agent may ask you before it installs Sheetsmith. [What the installation does](install.md#what-the-command-does)
helps you decide.

## Where the commands run

The steps below say `sheetsmith`, as a person types it. **An agent writes `~/.local/bin/sheetsmith` instead,** as its
shell may not know the short form. Both are the same program. Run every command in the worksheet folder. If each
command starts in a new shell, go there first:

```sh
mkdir -p ~/my-sheets
cd ~/my-sheets
~/.local/bin/sheetsmith --version
```

If there is no such file, [install Sheetsmith](install.md). The version printed here is the default.
In an existing project, read `tool` in `sheetsmith.config.yaml` for the version of the worksheets and their schema.
Sheetsmith selects that version offline. Ask the person before installing a missing version or changing a pin.

## 1. Create the file

```sh
sheetsmith new physics/spring --lang en --title 'Stretching a spring'
```

For a German worksheet, use `--lang de` and write `lang: de` in the file.

To start from an existing worksheet instead, [find it](commands.md#find-a-worksheet) with
`sheetsmith list 'physics forces' --format json`, then
[copy it](commands.md#copy-a-worksheet) with `new --from` and its `file`. Read `documents` even if `list`
exits with status 1: an unfinished draft elsewhere in the folder is enough for that, and the matches are
still good. In a shell, quote a `file` with spaces or special characters.

If the folder already has worksheets but not the subject `physics`, the error gives the line to add
to its config. The command writes a sample to `documents/physics/spring/document.yaml`.
Replace the whole sample, for this brief with:

```yaml
schema: 1
kind: worksheet
lang: en
title: Stretching a spring
subject: physics
level: { from: 8 }
duration: 20
topic: Forces
max_pages: { write: 1, compact: 1 }
lead: |
  Weights hang from a spring. The extension is how much longer the spring gets.
  It grows in proportion to the force.
items:
  - part:
      id: readings
      prompt: |
        Complete the table.
      work:
        table:
          head: [Force, Extension]
          align: [center, center]
          transpose: true
          rows:
            - [0 N, 0 cm]
            - [1 N, 2 cm]
            - [2 N, '{{4 cm}}']
            - [3 N, 6 cm]
            - [4 N, '{{8 cm}}']
  - part:
      id: diagram
      prompt: |
        Plot the extension against the force. Use one square for 1 N and one square for 1 cm.
      work: { graph: 60mm, x: force in N, y: extension in cm, ticks: true }
      solution:
        - text: |
            Plot the five pairs of values and join them with a ruler.
        - figure:
            plot:
              x: { from: 0, to: 5, step: 1, label: force in N }
              y: { from: 0, to: 9, step: 1, label: extension in cm }
              lines:
                - { connect: [[0, 0], [4, 8]] }
              points:
                - { at: [0, 0] }
                - { at: [1, 2] }
                - { at: [2, 4] }
                - { at: [3, 6] }
                - { at: [4, 8] }
            alt: A straight line from the origin to 4 newtons and 8 centimetres.
            width: 0.4
      result: a straight line from the origin to 4 N and 8 cm
  - part:
      id: predict
      prompt: |
        Predict the extension for a force of 5 N. Give a reason.
      work: { lines: 3 }
      solution: |
        Each newton stretches the spring by 2 cm, so 5 N stretch it by 5 · 2 cm = 10 cm.
      result: 10 cm, because each newton adds 2 cm
```

Answers belong only in `solution`, `result`, gaps such as `{{4 cm}}`, the `correct` marks of
choices and the pairs of a `matching` field, which students get unpaired. Everything else can reach students, including titles, labels and a figure's `alt`.

**Tip for a chart's `alt`:** name the axes with units and ranges, and one or two points a sighted student
can read off, but not the ones you ask for. “A rising line” is too little to work with. Say a task asks
how far a bike gets in 10 s and how fast it is:

```yaml
alt: >-
  Distance in metres (0 to 100) against time in seconds (0 to 30). A straight line
  starts at the origin and passes through the grid points 5 s, 20 m and 25 s, 100 m.
```

The student can work out both answers, but neither is stated.

For a), the key prints `Extension: 2 N → 4 cm; 4 N → 8 cm`. Give the table distinct row and
column labels so the tutor can tell which value goes where. If the key cannot use the labels,
it [lists the answers in printed order](authoring.md#tables-to-fill-in). Put the unit in the gap
if the student should write it too. Save `result` for a further answer. Repeating gap answers
there prints them twice.

## 2. Check and build

```sh
sheetsmith check spring --require-key --format json
sheetsmith build spring --png --format json
```

Run them one after the other, and `build` only when `check` exits with 0. The JSON is on standard
output. Each entry of `errors` has a place, a `code`, a `message` and a `hint`. After a build, take
the images to open from `pngs` in [the report](commands.md#machine-readable-build-report), not from
the folder, which can hold older files.

`--require-key` reports each `part` with [no entry at all in the key](commands.md#require-a-complete-answer-key).
One entry is enough, even if the part asks two questions. No command checks that the answers are
complete or right: solve every task yourself.

## 3. Look at every page

Exit status 0 does not mean that the worksheet is good. Open each PNG and check:

- **`write`:** the page is easy to read, the tasks are in order, and the space suits the answer. Here,
  the graph needs at least 8 squares upwards. No answer is visible.
- **`compact`:** every task makes sense without its writing space. Put instructions such as
  “Give a reason” in the `prompt`. A [writing space label](authoring.md#writing-space-and-page-breaks)
  without a gap disappears with the lines.
- **`solution`:** work through each task from the student copy, then compare method, numbers, units
  and graph.
- **`key`:** every entry matches the solution and answers the whole task.
- **The brief:** level, length and each requested task.

If a number and its unit split across lines, keep them together with a non-breaking space.
For example, the space in `8 €` is U+00A0. Paste the actual character into a `|` block.
For program output, write `` `total` = {{6}} `` with the [gap outside the backticks](text-math.md#yaml-and-text).

Report what you looked at, your assumptions and anything you could not check. If you cannot open
images, say so and leave this step to a person.

## 4. Change one exercise

> Replace c): ask which force stretches the spring by 7 cm, with squared space for the working.
> Leave a) and b) as they are.

Edit only the part with the id `predict`:

```yaml
  - part:
      id: predict
      prompt: |
        Which force stretches the spring by 7 cm? Show your working.
      work: { squares: 60mm }
      solution: |
        Each newton stretches the spring by 2 cm. 7 ÷ 2 = 3.5, so the force is 3.5 N.
      result: 3.5 N
```

- Change `prompt`, `work`, `solution` and `result` together, so that no old answer stays behind.
- Keep each `id` and use it in references such as `[@predict]`. In the
  [tenses lesson](../../fixtures/content/documents/english/tenses/document.yaml), `[@house]`
  prints d). Move that sentence up one place and the question about it will point to c).
- Do not reformat or rewrite the rest of the file. Compare it with the earlier version, for example
  with `git diff` if the folder is in Git.

Then repeat steps 2 and 3 for all four variants. A longer exercise can move the others.

While you edit by hand, `watch` rebuilds the student copy after each save:

```sh
sheetsmith watch spring --variant write
```

It runs until you press Ctrl-C, so an agent should repeat `check` and `build` instead.

## 5. Fix errors

Go to `file`, `line` and `column`, read the `hint`, correct the cause and run the same command again.
Do not remove a task, a solution or a limit from the brief just to get rid of an error.

| Code | Example | Correction |
| --- | --- | --- |
| `schema/wrong-type` | `result: 3.5` is a number | Write text: `result: 3.5 N` or `result: '3.5'` |
| `schema/column-count` | A table row lacks a cell | One cell per `head` entry; `''` for one that stays empty |
| `lint/missing-key-entry` | A drawing task has only a `solution` | Add a `result` with the expected points |
| `layout/page-budget` | `squares: 120mm` needs a second page | See below |
| `new/exists` | A worksheet has this name already | Leave it as it is. Ask the person, or choose another slug |
| `build/busy` | Another command uses the folder | Wait until it has finished, then run yours again |
| `config/tool-version` | The project needs another version | Ask the person whether to [install that version or upgrade the project](commands.md#check-the-tool-version) |

**When the page is too full,** the variant gets no PDF, and its `pngs` are empty. If this is its only
error and the limit is one page, the `hint` says how much is too much. With `squares: 120mm` in c):

```text
The content is about 23.4 mm too tall for one page.
```

Squares come in steps of 5 mm, so take away 25 mm: `squares: 95mm` fits. Go by the hint, not by how
much stands on the second page, as a block moves there whole. If the hint names a page break
instead, shortening does not help. [Page budgets](commands.md#how-much-is-too-much) has the details.

A build with `--png` also lists two images under `overflow`, the last allowed page and the first
extra one:

```text
build/spring/overflow/write/page-1.png
build/spring/overflow/write/page-2.png
```

Here c) moved as a whole. Shorten where there is space to spare, and leave enough to write the answer.

**When two fixed requirements conflict,** for example a longer c), unchanged a) and b), and one page,
first shorten only what you were asked to change. If that is not enough, do not edit other
exercises, raise `max_pages` or create a handout. Report the conflict and what each way out would
change, and let the person who wrote the brief choose.

## 6. Hand it out

Create the handout when a person has approved the pages, or when the brief allows a local handout
without asking and you have inspected every page:

```sh
sheetsmith handout spring --png
```

The command only writes a local folder. Sharing it is up to the tutor, not the agent. Share only the
new folder that the command names. **Never share `build/` or `document.yaml`.** Both hold the answers,
also after a build of student copies only.

`--png` also writes the pages of this build as private images to `build/spring/` and lists them apart from
the handout. Look at each one, or at the PDF in the new folder. Then print what it holds, with the path the command named:

```sh
sheetsmith inspect handout/spring/spring.pdf
```

Compare the title, page text, reading order, alt texts and metadata with your answers. The report finds
no answers by itself, and [some places it cannot read](handout.md#read-what-is-inside-the-pdf). It runs
locally and sends nothing. Tell the tutor what you read and what you could not check. The tutor should
look at the PDF too before sharing it.

Without `--png`, `handout` removes the student copy's earlier PNGs from `build/`. After any change,
create a new handout.

## Look up a field

| You need | Read |
| --- | --- |
| Lines, squares, a graph or a page break | [Writing space](authoring.md#writing-space-and-page-breaks) |
| Boxes to tick | [Choices and statements](authoring.md#choices-and-truefalse-statements) |
| Pairs to match | [Matching](authoring.md#matching) |
| Words to choose from | [Word bank](authoring.md#word-bank) |
| A value table or a measurement table | [Tables to fill in](authoring.md#tables-to-fill-in) |
| A printed program or its output | [Code listings](authoring.md#code-listings) |
| A printed graph or function curve | [Plots](plots.md) and [functions](plots.md#functions) |
| Formulas, units and gaps | [Text and math](text-math.md) |
| Any key, its values and its default | [Field reference](fields.md) |
