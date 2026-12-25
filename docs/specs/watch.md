# Spec amendment: Watching a worksheet

> Status: Experimental, second lab run, 2026-12-24. Applies to the local branch `sheetsmith-lab` only and is not signed
> off by the maintainer. Where it is silent, [core](core.md) and the [lab amendment](lab.md) apply. It brings core's
> phase D command `sheetsmith watch` forward.

Goal: someone revising one worksheet saves a file and sees the new pages, without typing a command. The user guide has
the [behaviour](../user/commands.md#rebuild-while-you-edit). This page has the reasons.

## Decisions

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| W-01 | Every round is the text mode of `build`, with the same checks, output and removal of outdated PDFs. | One behaviour to learn and maintain. A PDF disappears while its source has an error, so no old page passes for the current one. | Build into a separate preview folder. |
| W-02 | The sources are polled every 250 ms with one `stat` per file. No file system events. | One code path for Linux and macOS. Replaced, removed and recreated files or folders need no special case, and network folders work. It costs a little idle CPU. | Use `fs.watch` to wake the loop and keep the snapshot as the truth. |
| W-03 | A build starts once two looks in a row, 250 ms apart, agree. | It joins the steps of one save and quick successive saves. A build starts up to half a second after a save. | Change `INTERVAL_MS`. |
| W-04 | The sources are described before a build and compared with that state after it. | An edit during a build always leads to another one. Builds never overlap. | None needed. |
| W-05 | The lock is held for one build at a time. After `build/busy` the watch says so once and tries again every half second. | Other commands work between two builds. A command that meets a running build gets `build/busy` itself. | None needed. |
| W-06 | If the first build cannot start, for example for a slug with neither a worksheet nor a [draft](authoring.md#working-beside-unfinished-drafts), the command ends with status 1. Later the same error is printed and the watch goes on. A draft of that name, such as a folder without a `document.yaml`, is reported as `config/missing-document`, and the watch waits for the correction from the start. | A typing error should not wait for ever, but a folder can vanish for a moment while someone works. A draft shows that the name is meant. | Always go on. |
| W-07 | After Ctrl-C, `SIGTERM` or `SIGHUP` the watch waits until Typst has ended and the lock is released, then exits with 0. If the latest state was not built, it says that PDFs may be missing or out of date and to run `build`. Other errors are still printed. | A terminal sends Ctrl-C to Typst too, so it interrupts a running build after the old PDF was removed. Typst in its own process group would finish, but a Typst that hangs could then not be stopped with Ctrl-C, and could outlive a watch that is killed. A signal to the watch alone lets the build finish. A wrapper such as pnpm can pass on a second Ctrl-C, which must not leave a lock. One that arrives after the last line can still set the exit status. | Run Typst in its own process group during `watch`. |
| W-08 | `--variant` as in `build`, instead of core's `watch <slug> [variant]`. No `--format` or `--pdf-standard`. | One syntax for both commands. JSON would need a stream format, and nobody has asked for one. | Add the options. |
| W-09 | A missing `document.yaml` in a selected worksheet folder clears the matching full IR on `check` and the generated output identified by the student IR on `build`. Once `watch` finds the worksheet, it remembers its name for cleanup even if its folder disappears. | Even a partial build can leave stale PDFs. A new command has no history for an unknown name or misplaced YAML file alone. A missing or damaged student IR cannot identify a previous build. Its files stay in place. | Keep the missing-file rule and warn about stale output when a folder disappears. |

## What is watched

- `sheetsmith.config.yaml`.
- The presence of `documents/<subject>/<slug>/` in each subject and every file below it. An empty folder of the
  same name in another subject blocks the build. Removing it starts a new build.
- `tokens.json`, `fonts/` and `assets/` of the config's theme and of every theme it extends. The list is read again
  after each change. If a theme has an error, it ends at that theme until the error is fixed.

A file change is a new path, inode, size, modification time or mode. Files whose names start with `.`, end with `~` or look
like `#name#` do not count, as editors create them. `build/` and `handout/` are never looked at.

## Left open

- Sources elsewhere: figures outside the worksheet's folder, files in linked folders, and errors in other worksheet
  folders, such as a duplicate slug. They are read by each build, but do not start one.
- New commits and the tool's own files. The revision stamp is as fresh as the last build.
- Several worksheets at once, a viewer and a browser preview.
