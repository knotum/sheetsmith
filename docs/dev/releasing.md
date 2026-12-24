# Releasing

A release is a version in `package.json`, a tag `v<version>` and a GitHub release with the changelog.
Only the maintainer releases: a release exists once the maintainer merges the release pull request.
Nothing is published to npm.

## What happens on its own

1. Every push to `main` runs the [release workflow](../../.github/workflows/release.yml). It opens or updates one
   pull request, `chore(main): release <version>`, from the `feat:` and `fix:` commits since the last release.
2. That pull request sets the version in `package.json`, in `.release-please-manifest.json`, in every
   `fixtures/**/sheetsmith.config.yaml` and in the example of the [first worksheet](../public/index.md), and it
   adds the entries to `CHANGELOG.md`. CI runs `just check` on it.
3. When the maintainer merges it, the next run of the workflow creates the tag and the GitHub release.
4. The same run tells the [documentation site](https://github.com/knotum/docs), which opens a pull request there
   that pins the release. The site shows the released guides once that pull request is merged and deployed.

Before the first release, the version is `0.0.0`. The first release is `0.1.0`.

## Keep a version in step

A content repository pins the exact tool version, so every place that names it must change with a release.
The release pull request only changes lines that carry a marker.

- A fixture config writes its pin as `tool: '0.0.0' # x-release-please-version`. The quotes are needed: a comment
  after unquoted text is the lint error `yaml/comment-after-text`. A new fixture config under `fixtures/` is
  picked up by its file name.
- A Markdown page puts `<!-- x-release-please-start-version -->` before and `<!-- x-release-please-end -->` after
  the block that names the version. Add the page to `extra-files` in
  [release-please-config.json](../../release-please-config.json). The documentation site does not show these
  comments.
- `fixtures/invalid/config/tool-version/` pins another version on purpose and has no marker.

A fixture without the marker keeps the old version, and `just check` fails on the release pull request with
`config/tool-version`.

## If the documentation site was not told

Start the workflow _Pin product release_ in knotum/docs by hand with the repository, the version without `v` and
the commit of the tag.
