---
type: "Reference"
title: "okfpm pull"
description: "Download a bundle from an OCI registry and extract it."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/pull-command.ts"
    title: "The pull command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm pull

Download a bundle from an OCI registry and extract it.[^docs]

```text
okfpm pull [options] <reference> [directory]
```

| Option | What it does |
|---|---|
| `-f, --force` | replace the content of a directory that is not empty |
| `--plain-http` | use plain HTTP instead of HTTPS |

`pull` does not touch a project: use [add](add.md) to depend on a bundle.

[^docs]: Summarized from `okfpm pull --help` and the CLI commands page.
