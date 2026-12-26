# Build your first worksheet

Create a short addition exercise and print it with and without the worked answer.
Run the commands from a Sheetsmith checkout after the [quickstart](../../README.md#quickstart).

## Create a content folder

Pick an empty folder for your work. This example uses `my-sheets` beside the checkout.

```sh
mkdir -p ../my-sheets/documents/maths/addition
```

Save this as `../my-sheets/sheetsmith.config.yaml`. The config names the subjects
you can use across worksheets.

<!-- x-release-please-start-version -->

```yaml
tool: 0.0.0
subjects:
  maths: { en: Maths }
```

<!-- x-release-please-end -->

## Write the exercise

Save this as `../my-sheets/documents/maths/addition/document.yaml`. The subject
matches the folder `maths`. The last folder, `addition`, gives the worksheet its
name on the command line.

```yaml
schema: 1
kind: worksheet
title: Adding numbers
subject: maths
level: { from: 3 }
topic: Addition
items:
  - part:
      id: sum
      prompt: |
        Find the sum of 2 and 3.
      work: { lines: 2 }
      solution: |
        Counting three more than two gives five.
      result: '5'
```

## Check the result

```sh
pnpm sheetsmith check addition --root ../my-sheets
pnpm sheetsmith build addition --root ../my-sheets
```

Open `../my-sheets/build/addition/addition.pdf`. You should see the question
and two writing lines. Compare it with `addition-solution.pdf`, which shows the
reasoning and highlights the result. Change `lines` to `4` and rebuild to see
which copy changes.

For students, share only `addition.pdf` or `addition-compact.pdf`. The same folder
contains the solution, the answer key and intermediate files with answers.

Next, [add a second problem](authoring.md#documents-problems-and-parts),
[write a formula](text-math.md#formulas) or [choose output variants](commands.md#build-pdfs).
