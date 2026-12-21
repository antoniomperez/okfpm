# okfpm documentation

The documentation site of okfpm, built with [Astro Starlight](https://starlight.astro.build). It needs Node.js 22.23.4 or later.

- Pages are Markdown files in `src/content/docs/`, written by hand, except `reference/cli.md`, which `npx projen docs:cli` generates from `okfpm --help`, and `releases/index.md`, which `npx projen docs:releases` generates from the release tags and git ignores.
- `npx projen docs:dev` at the root of the repository serves the site while you edit it.
- `npx projen build` builds the site and fails when a page links to nothing.
- The site has no versions: every release deploys the documentation of its tag to GitHub Pages, and the release notes page links to the changelog of every release.
