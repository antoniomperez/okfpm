---
type: "Reference"
title: "okfpm remove"
description: "Remove a bundle from the project."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/remove-command.ts"
    title: "The remove command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm remove

Remove a bundle from the project.[^docs]

```text
okfpm remove [options] <name>
```

| Option | What it does |
|---|---|
| `-C, --cwd <directory>` | root directory of the project |

It removes the bundle from `okfpm.yaml`, the lock and `.okf/`.

[^docs]: Summarized from `okfpm remove --help` and the CLI commands page.
