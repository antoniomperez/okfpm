---
type: "Reference"
title: "okfpm validate"
description: "Check a bundle against the OKF structural rules."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/validate-command.ts"
    title: "The validate command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:35:06Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm validate

Check a bundle against the OKF structural rules.[^docs]

```text
okfpm validate [options] [directory]
```

| Option | What it does |
|---|---|
| `--strict` | exit with an error when the bundle has problems |
| `--require-reviewed` | fail when a concept has no current verification by a `human:` actor |
| `--json` | print the report as JSON |

Problems are warnings unless `--strict` is given; with `--require-reviewed`, a concept that is not human-reviewed always fails, under the rule `unreviewed-concept`. Without it, `validate` lists those concepts and their trust tier without failing. The directory defaults to the current one. See [JSON output](../json-output.md) for `--json`.

[^docs]: Summarized from `okfpm validate --help` and the CLI commands page.
