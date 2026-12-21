# okfpm

okfpm is a package manager for [Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format) (OKF) bundles. It validates bundles, publishes them to any OCI registry as deterministic artifacts, and installs them into the `.okf/` directory of a repository, pinned in a lock file. A repository can also write its own bundles next to its code, and okfpm keeps the instructions of `AGENTS.md` and `CLAUDE.md` in step, so agents know how to read and write that knowledge.

```sh
npm install --global okfpm
okfpm init
okfpm add ghcr.io/acme/runbooks:^1.2
```

Read the documentation at <https://antoniomperez.github.io/okfpm/>.

## What is in this repository

| Path | What it is |
|---|---|
| `packages/cli/` | The `okfpm` CLI, published to npm |
| `plugins/okfpm/` | The okfpm plugin for Claude Code, served by the marketplace in `.claude-plugin/` |
| `docs/` | The documentation site, built with Astro Starlight |
| `knowledge/` | The OKF bundles written in this repository, one per subdirectory. `knowledge/okfpm/` summarizes the documentation for agents and is published to `ghcr.io/antoniomperez/okfpm-knowledge` |

Install the Claude Code plugin with:

```sh
claude plugin marketplace add antoniomperez/okfpm
claude plugin install okfpm@okfpm
```

## The knowledge bundles

Every OKF bundle of this repository lives in its own subdirectory of `knowledge/`. To add one, run `okfpm init --author knowledge/<bundle>` and then `npx projen`: every build validates each bundle, and every release publishes, under the release version, those whose `index.md` sets `x-okfpm-repository`. A bundle is published only when a person has reviewed every concept: `okfpm push --require-reviewed` refuses a concept without a current `verified` entry from a `human:` id. The same rule guards `main`: on every pull request, the check "Every concept is reviewed" (`npx projen knowledge:review`) fails while a concept is not reviewed, and the pull request cannot be merged.

`knowledge/okfpm/` is written by hand and kept in step with `docs/`.

The `log.md` of each bundle is its change history. It always has one line per concept and per change, under the `## YYYY-MM-DD` section of the day, newest first:

```markdown
* **Creation**: Added [okfpm push](reference/cli/push.md), a Reference, from `okfpm push --help` and the "CLI commands" page of the okfpm documentation.
* **Update**: [okfpm push](reference/cli/push.md) describes `--require-reviewed`, from `okfpm push --help`.
* **Verification**: human:antonio-marquez reviewed and confirmed [okfpm push](reference/cli/push.md).
```

Never write one line for several concepts: a change that touches ten concepts writes ten lines.

## License

Apache-2.0
