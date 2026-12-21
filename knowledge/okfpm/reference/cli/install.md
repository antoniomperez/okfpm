---
type: "Reference"
title: "okfpm install"
description: "Install the bundles of okfpm.yaml."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/install-command.ts"
    title: "The install command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm install

Install the bundles of okfpm.yaml.[^docs]

```text
okfpm install [options]
```

| Option | What it does |
|---|---|
| `--frozen-lockfile` | install exactly what `okfpm.lock` pins and fail if it is out of date |
| `-f, --force` | discard local changes to installed bundles |
| `--json` | print what changed as JSON |
| `-C, --cwd <directory>` | root directory of the project |

It refuses to overwrite a modified bundle without `--force`. Use `--frozen-lockfile` in CI.

[^docs]: Summarized from `okfpm install --help` and the CLI commands page.
