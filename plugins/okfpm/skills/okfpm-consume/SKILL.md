---
name: okfpm-consume
description: "Set up and use Open Knowledge Format (OKF) bundles in a repository with okfpm: okfpm init, add, install, update, remove and verify, the .okf/ directory, okfpm.yaml and okfpm.lock. Use when the user wants to depend on, install, update or check OKF bundles, or works with files under .okf/."
---

# Use OKF bundles in a repository

okfpm installs Open Knowledge Format (OKF) bundles published to OCI registries into the `.okf/` directory of a repository, pinned by a lock file, the way a package manager installs dependencies.

## What okfpm keeps in a repository

| Path | What it is | In git |
|---|---|---|
| `.okf/okfpm.yaml` | The bundles the repository depends on, each with a semver range or a tag | yes |
| `.okf/okfpm.lock` | The exact artifact installed for each bundle: tag, manifest digest and content digest | yes |
| `.okf/index.md` | Generated index of the installed bundles | yes |
| `.okf/<bundle>/` | The read-only files of each bundle | no, ignored |
| Block between `<!-- okfpm:begin -->` and `<!-- okfpm:end -->` in `AGENTS.md` or `CLAUDE.md` | Generated instructions for agents | yes |

Never edit `.okf/<bundle>/`, `.okf/index.md`, the lock file or the managed blocks by hand. The source of truth of a bundle is its registry: a change to a bundle belongs in the repository that publishes it.

## Set up a repository

1. Run `okfpm init`. Pass `--agents-file <file>` to choose which agent instruction files get the managed block; by default okfpm uses `AGENTS.md` and `CLAUDE.md`, the ones that exist or both.
2. Add each bundle with `okfpm add <registry>/<repository>:<range or tag>`, for example `okfpm add ghcr.io/acme/runbooks:^1.2`. Use `--name <name>` when the last segment of the repository is not a good directory name.
3. Commit `.okf/okfpm.yaml`, `.okf/okfpm.lock`, `.okf/index.md`, `.okf/.gitignore` and the agent instruction files. okfpm never edits the `.gitignore` of the repository: `.okf/.gitignore` ignores the installed bundles.

Prefer a caret range such as `^1.2` so `okfpm update` can bring compatible versions; use an exact version to pin one.

## Day to day

- `okfpm install` installs what the lock pins; in CI use `okfpm install --frozen-lockfile`, which fails when the lock does not match the manifest.
- `okfpm update [names...]` installs the newest versions the ranges allow and updates the lock.
- `okfpm remove <name>` removes a bundle.
- `okfpm list` shows the bundles, the versions the lock pins and whether they are intact, offline; `okfpm outdated` shows which bundles `okfpm update` would change and the latest version of each, even outside its range.
- In Claude Code, `/okfpm` opens a side panel with the detail of every bundle.
- To write the repository's own OKF knowledge, such as a `wiki/`, use the `okfpm-author` skill: `okfpm init --author <directory>`.
- `okfpm verify` fails when a bundle is missing or was modified and lists the changed files. `okfpm install --force` restores the bundles, discarding local changes.

## Registries and credentials

okfpm reads Docker credentials (`~/.docker/config.json`, credential helpers and stores), so `docker login <registry>` is enough. In CI, set `OKFPM_REGISTRY_HOST`, `OKFPM_REGISTRY_USERNAME` and `OKFPM_REGISTRY_PASSWORD`. Use `--plain-http` only for a local registry.

## Reading the bundles

Start from `.okf/index.md`, then the `index.md` of each bundle. A Markdown file with a `type` in its frontmatter is a concept; use its `title`, `description`, `sources`, `verified` and `status` to judge provenance, trust and freshness before relying on it.