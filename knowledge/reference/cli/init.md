---
type: "Reference"
title: "okfpm init"
description: "Prepare a project to install OKF bundles in .okf/ and to write its own."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/init-command.ts"
    title: "The init command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm init

Prepare a project to install OKF bundles in .okf/ and to write its own.[^docs]

```text
okfpm init [options]
```

| Option | What it does |
|---|---|
| `--agents-file <file...>` | agent instruction files to maintain (default: `AGENTS.md` and `CLAUDE.md`, those that exist) |
| `--author <directory...>` | directories of OKF bundles written in this project, such as `wiki`; creates a minimal `index.md` when missing |

It creates `.okf/` with `okfpm.yaml`, `okfpm.lock`, `index.md` and `.gitignore`, and an okfpm block in the agent instruction files. Running it again keeps what the project declares. See [Project files](../project-files.md).

[^docs]: Summarized from `okfpm init --help` and the CLI commands page.
