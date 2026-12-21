---
type: "Reference"
title: "okfpm pack"
description: "Pack a bundle into a deterministic .tgz archive."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/pack-command.ts"
    title: "The pack command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm pack

Pack a bundle into a deterministic .tgz archive.[^docs]

```text
okfpm pack [options] [directory]
```

| Option | What it does |
|---|---|
| `-o, --output <file>` | archive to write (default: `<directory name>.okf.tgz`) |
| `--strict` | fail when the bundle has validation problems |

The same bundle always gives the same archive and digest.

[^docs]: Summarized from `okfpm pack --help` and the CLI commands page.
