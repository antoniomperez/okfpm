# okfpm

[![OKF v0.3](https://img.shields.io/badge/OKF-v0.3-0A7EA4)](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-D97757?logo=claude&logoColor=white)](https://github.com/antoniomperez/okfpm#readme)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-FE5196?logo=conventionalcommits&logoColor=white)](https://www.conventionalcommits.org/)
[![built with projen](https://img.shields.io/badge/built%20with-projen-ffd43b)](https://projen.io/)

[![npm version](https://img.shields.io/npm/v/okfpm?logo=npm)](https://www.npmjs.com/package/okfpm)
[![Node.js version](https://img.shields.io/node/v/okfpm?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![install size](https://packagephobia.com/badge?p=okfpm)](https://packagephobia.com/result?p=okfpm)
[![license](https://img.shields.io/github/license/antoniomperez/okfpm)](https://github.com/antoniomperez/okfpm/blob/main/LICENSE)

[![integration](https://github.com/antoniomperez/okfpm/actions/workflows/integration.yml/badge.svg?branch=main)](https://github.com/antoniomperez/okfpm/actions/workflows/integration.yml)
[![e2e](https://github.com/antoniomperez/okfpm/actions/workflows/e2e.yml/badge.svg?branch=main)](https://github.com/antoniomperez/okfpm/actions/workflows/e2e.yml)

okfpm is a package manager for [Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format) (OKF) bundles. An OKF bundle is a folder of Markdown files with YAML frontmatter that documents data, metrics, policies and procedures for people and agents. okfpm validates bundles, publishes them to any OCI registry as deterministic artifacts, and installs them into the `.okf/` directory of a repository, pinned in a lock file.

It is a single executable with no runtime dependencies and needs Node.js 22.12 or later.

## Install

```sh
npm install --save-dev okfpm
```

Or run it without installing it with `npx okfpm`, `pnpm dlx okfpm`, `yarn dlx okfpm` or `bunx okfpm`.

## Consume bundles

```sh
okfpm init
okfpm add ghcr.io/acme/runbooks:^1.2
```

`init` creates `.okf/` and an okfpm block in `AGENTS.md` and `CLAUDE.md` that tells agents how to read the bundles. `add` installs the highest release in the range into `.okf/runbooks/` and pins it in `.okf/okfpm.lock`. Commit `.okf/okfpm.yaml`, `.okf/okfpm.lock`, `.okf/index.md` and `.okf/.gitignore`; elsewhere and in CI, `okfpm install --frozen-lockfile` installs exactly what the lock pins.

## Write and publish bundles

```sh
okfpm init --author wiki
okfpm validate wiki --strict
okfpm push wiki ghcr.io/acme/wiki:1.0.0 --require-reviewed
```

`init --author` declares a bundle written in the repository and adds the OKF writing rules for agents. `validate` checks the structural rules of OKF and lists the concepts no person has reviewed yet. `push` publishes the bundle with the credentials of `docker login`, or of `OKFPM_REGISTRY_HOST`, `OKFPM_REGISTRY_USERNAME` and `OKFPM_REGISTRY_PASSWORD`; with `--require-reviewed`, only when every concept is reviewed.

## Commands

| Command | What it does |
|---|---|
| `validate [directory]` | Check a bundle against the OKF structural rules |
| `pack [directory]` | Pack a bundle into a deterministic .tgz archive |
| `push [directory] [reference]` | Pack a bundle and publish it to an OCI registry |
| `pull <reference> [directory]` | Download a bundle from an OCI registry and extract it |
| `inspect <reference>` | Show the metadata of a published bundle without downloading it |
| `init` | Prepare a project to install OKF bundles in .okf/ and to write its own |
| `add <reference>` | Add a bundle to the project and install it |
| `remove <name>` | Remove a bundle from the project |
| `install` | Install the bundles of okfpm.yaml |
| `update [names...]` | Install the newest versions the requirements allow |
| `outdated` | List the bundles with newer versions in their registry |
| `list` | List the bundles of the project and the versions installed |
| `verify` | Check that the installed bundles are present and unmodified |

Run `okfpm <command> --help` for the options of each command.

## Documentation

Read the full documentation at <https://antoniomperez.github.io/okfpm/>. For Claude Code, the [okfpm plugin](https://github.com/antoniomperez/okfpm) installs, protects and shows the bundles of a repository.

## License

Apache-2.0
