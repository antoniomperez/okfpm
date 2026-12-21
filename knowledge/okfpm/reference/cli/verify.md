---
type: "Reference"
title: "okfpm verify"
description: "Check that the installed bundles are present and unmodified."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/verify-command.ts"
    title: "The verify command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm verify

Check that the installed bundles are present and unmodified.[^docs]

```text
okfpm verify [options]
```

| Option | What it does |
|---|---|
| `--json` | print the problems as JSON |
| `-C, --cwd <directory>` | root directory of the project |

It fails when a bundle is missing, not locked or modified, and lists the changed files. Restore with `okfpm install --force`.

[^docs]: Summarized from `okfpm verify --help` and the CLI commands page.
