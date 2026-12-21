---
type: "Reference"
title: "okfpm list"
description: "List the bundles of the project and the versions installed."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/list-command.ts"
    title: "The list command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm list

List the bundles of the project and the versions installed.[^docs]

```text
okfpm list|ls [options]
```

| Option | What it does |
|---|---|
| `--json` | print every bundle as JSON |
| `-C, --cwd <directory>` | root directory of the project |

Each bundle shows its locked version, title and state: intact, modified, missing or not locked. Bundles written in the project are listed too. It works offline.

[^docs]: Summarized from `okfpm list --help` and the CLI commands page.
