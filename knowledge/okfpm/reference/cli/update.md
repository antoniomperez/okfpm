---
type: "Reference"
title: "okfpm update"
description: "Install the newest versions the requirements allow."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/update-command.ts"
    title: "The update command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm update

Install the newest versions the requirements allow.[^docs]

```text
okfpm update [options] [names...]
```

| Option | What it does |
|---|---|
| `-f, --force` | discard local changes to installed bundles |
| `-C, --cwd <directory>` | root directory of the project |

Without names it updates every bundle. Check first with [outdated](outdated.md).

[^docs]: Summarized from `okfpm update --help` and the CLI commands page.
