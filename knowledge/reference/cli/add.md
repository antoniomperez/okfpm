---
type: "Reference"
title: "okfpm add"
description: "Add a bundle to the project and install it."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/add-command.ts"
    title: "The add command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm add

Add a bundle to the project and install it.[^docs]

```text
okfpm add [options] <reference>
```

| Option | What it does |
|---|---|
| `-n, --name <name>` | local name of the bundle (default: the last segment of the repository) |
| `-C, --cwd <directory>` | root directory of the project |
| `--plain-http` | use plain HTTP instead of HTTPS |

The reference is `<registry>/<repository>:<range or tag>`, such as `ghcr.io/acme/runbooks:^1.2`.

[^docs]: Summarized from `okfpm add --help` and the CLI commands page.
