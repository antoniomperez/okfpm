# okfpm documentation

The documentation site of okfpm, built with [Astro Starlight](https://starlight.astro.build). It needs Node.js 22.23.4 or later.

- Pages are Markdown files in `src/content/docs/`, written by hand, except `reference/cli.md`, which `npx projen docs:cli` generates from `okfpm --help`.
- `npx projen docs:dev` at the root of the repository serves the site while you edit it.
- `npx projen build` builds the site and fails when a page links to nothing.
- Every release publishes the documentation of its tag into `<major>.<minor>/` of the `gh-pages` branch, and the newest version into `latest/`.
