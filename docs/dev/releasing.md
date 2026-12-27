# Releasing

A release is a version in `package.json`, a tag `v<version>` and a GitHub release with the changelog.
Only the maintainer releases: a release exists once the maintainer merges the release pull request.
Nothing is published to npm.

## What happens on its own

1. Every push to `main` runs the [release workflow](../../.github/workflows/release.yml). It opens one pull
   request, `chore(main): release <version>`, from the `feat:`, `fix:`, `perf:` and `revert:` commits and the
   breaking changes since the last release, and it rebuilds that pull request on every later push.
2. That pull request sets the version in `package.json`, in `.release-please-manifest.json` and on every marked
   line: in the fixture configs, in the example of the [first worksheet](../public/index.md) and in the example
   config of the [core spec](../specs/core.md). It adds the entries to `CHANGELOG.md`. CI runs `just check` on it.
3. When the maintainer merges it, the next run of the workflow creates the tag and the GitHub release.
4. The same run tells the [documentation site](https://github.com/knotum/docs), which opens a pull request there
   that pins the release. The site shows the released guides once that pull request is merged and deployed.

Before the first release, the version is `0.0.0`. The first release is `0.1.0`.
The first release waits until Sheetsmith is usable: the pull request `chore(main): release 0.1.0` stays open until
then and collects the changes. Until the first release, the documentation site pins a commit without a version.

## Release a change that opens no release pull request

Commits of the other types, such as `docs:`, `test:` and `chore:`, open no release pull request. A corrected guide
therefore reaches the documentation site only with the next release. To release it now, the maintainer ends the
message of the squash commit with a footer that names the next version:

```text
docs: correct the gap syntax in the authoring guide

Release-As: 0.1.1
```

The workflow then opens the release pull request for that version.

## Keep a version in step

A content repository pins the exact tool version. A release updates this checkout's marked examples.
Each content repository chooses when to [adopt the new pin](../public/commands.md#check-the-tool-version)
and rebuild its worksheets.
The release pull request only changes lines that carry a marker.

- A fixture config writes its pin as `tool: '0.0.0' # x-release-please-version`. The quotes are needed: a comment
  after unquoted text is the lint error `yaml/comment-after-text`. A new `sheetsmith.config.yaml` under `fixtures/`
  is found by its file name, and only its marked line changes.
- A Markdown page puts `<!-- x-release-please-start-version -->` before and `<!-- x-release-please-end -->` after
  the block that names the version. Add the page to `extra-files` in
  [release-please-config.json](../../release-please-config.json). The documentation site does not show these
  comments.
- `fixtures/invalid/config/tool-version/` pins another version on purpose and has no marker.

A fixture without the marker keeps the old version, and `just check` fails on the release pull request with
`config/tool-version`. A test checks the marked examples in the first worksheet guide and the core spec
against the same tool version.

## If the documentation site was not told

Start the workflow _Pin product release_ in knotum/docs by hand with the repository, the version without `v` and
the commit of the tag.
