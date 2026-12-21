---
type: "Reference"
title: "okfpm inspect"
description: "Show the metadata of a published bundle without downloading it."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/inspect-command.ts"
    title: "The inspect command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm inspect

Show the metadata of a published bundle without downloading it.[^docs]

```text
okfpm inspect [options] <reference>
```

| Option | What it does |
|---|---|
| `--json` | print the manifest as JSON |
| `--plain-http` | use plain HTTP instead of HTTPS |

It prints the reference pinned to its manifest digest, the artifact type and the bundle layer. See [Artifact format](../artifact-format.md).

[^docs]: Summarized from `okfpm inspect --help` and the CLI commands page.
