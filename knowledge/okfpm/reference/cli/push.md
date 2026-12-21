---
type: "Reference"
title: "okfpm push"
description: "Pack a bundle and publish it to an OCI registry."
tags:
  - "cli"
  - "command"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/cli/"
    title: "okfpm documentation: CLI commands"
  - id: "source"
    resource: "https://github.com/antoniomperez/okfpm/blob/main/packages/cli/src/cli/commands/push-command.ts"
    title: "The push command"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:27:27Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# okfpm push

Pack a bundle and publish it to an OCI registry.[^docs]

```text
okfpm push [options] [directory] [reference]
```

| Option | What it does |
|---|---|
| `-t, --tag <tag>` | tag to publish under |
| `--strict` | fail when the bundle has validation problems |
| `--require-reviewed` | fail when a concept has no current verification by a `human:` actor |
| `--plain-http` | use plain HTTP instead of HTTPS |

Without a reference, the repository comes from `x-okfpm-repository` in the root `index.md`. The reference needs a tag, in the reference or with `--tag`. With `--require-reviewed`, nothing is published while a concept is not human-reviewed. See [Publish bundles](../../guides/publish-bundles.md).

[^docs]: Summarized from `okfpm push --help` and the CLI commands page.
