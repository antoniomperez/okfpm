# okfpm

okfpm is a package manager for [Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format) (OKF) bundles. It validates bundles, publishes them to any OCI registry as deterministic artifacts, and installs them into the `.okf/` directory of a repository, pinned in a lock file. A repository can also write its own bundles next to its code, and okfpm keeps the instructions of `AGENTS.md` and `CLAUDE.md` in step, so agents know how to read and write that knowledge.

```sh
npm install --global okfpm
okfpm init
okfpm add ghcr.io/acme/runbooks:^1.2
```

Read the documentation at <https://antoniomperez.github.io/okfpm/latest/>.

## What is in this repository

| Path | What it is |
|---|---|
| `packages/cli/` | The `okfpm` CLI, published to npm |
| `plugins/okfpm/` | The okfpm plugin for Claude Code, served by the marketplace in `.claude-plugin/` |
| `docs/` | The documentation site, built with Astro Starlight |

Install the Claude Code plugin with:

```sh
claude plugin marketplace add antoniomperez/okfpm
claude plugin install okfpm@okfpm
```

## License

Apache-2.0
