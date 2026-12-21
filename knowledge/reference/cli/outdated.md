---
type: "Reference"
title: "okfpm outdated"
description: "List the bundles with newer versions in their registry."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/outdated-command.ts"
    title: "The outdated command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm outdated

List the bundles with newer versions in their registry.[^docs]

```text
okfpm outdated [options]
```

| Option | What it does |
|---|---|
| `--json` | print the report as JSON |
| `-C, --cwd <directory>` | root directory of the project |

For each bundle it shows the locked version, the one `update` would install and the newest release, also outside the range. A tag moved to other content counts as an update. It never changes the project and always exits with 0.

[^docs]: Summarized from `okfpm outdated --help` and the CLI commands page.
