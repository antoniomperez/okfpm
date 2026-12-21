---
type: "Guide"
title: "Consume bundles"
description: "Add, install, update, verify and list the OKF bundles a repository depends on."
tags:
  - "consume"
  - "install"
  - "lock"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/guides/consuming-bundles/"
    title: "okfpm documentation: Consuming bundles"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# Consume bundles

A consumer repository installs bundles published by others into `.okf/<name>/`, pinned in `.okf/okfpm.lock`.[^docs]

1. `okfpm init` creates `.okf/` and the okfpm block of `AGENTS.md` and `CLAUDE.md`.
2. `okfpm add ghcr.io/acme/runbooks:^1.2` resolves the highest release tag in the range, installs it and locks it.
3. Commit `.okf/okfpm.yaml`, `.okf/okfpm.lock`, `.okf/index.md` and `.okf/.gitignore`. The installed bundles are read-only and ignored by git: their source of truth is the registry.
4. Elsewhere, and in CI, `okfpm install --frozen-lockfile` installs exactly what the lock pins.

A requirement is a semver range, such as `^1.2`, which ignores pre-releases, or a tag used as is, such as `stable`.

| Task | Command |
|---|---|
| Find newer versions | [okfpm outdated](../reference/cli/outdated.md) |
| Update within the ranges | [okfpm update](../reference/cli/update.md) |
| Check nothing changed | [okfpm verify](../reference/cli/verify.md) |
| Discard local changes | `okfpm install --force` |
| See what is installed | [okfpm list](../reference/cli/list.md) |

Never edit an installed bundle: changes belong in the repository that publishes it.

[^docs]: From the Consuming bundles guide of the okfpm documentation.
