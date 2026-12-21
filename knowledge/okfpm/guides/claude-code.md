---
type: "Guide"
title: "Claude Code plugin"
description: "What the okfpm plugin for Claude Code installs, protects and shows."
tags:
  - "claude-code"
  - "plugin"
  - "agents"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/guides/claude-code/"
    title: "okfpm documentation: Claude Code plugin"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# Claude Code plugin

Install it with `claude plugin marketplace add antoniomperez/okfpm` and `claude plugin install okfpm@okfpm`. It ships its own okfpm and does nothing outside repositories with `.okf/okfpm.yaml`.[^docs]

| When | What happens |
|---|---|
| A session starts or resumes | `okfpm install --frozen-lockfile` |
| Claude edits a file below `.okf/<bundle>/` | The edit is refused: installed bundles are read-only |
| Claude stops | `okfpm verify`, and once a request to restore a modified bundle with `okfpm install --force` |

It adds the `okfpm-consume` and `okfpm-author` skills, the `/okfpm:add`, `/okfpm:update` and `/okfpm:verify` commands and, where mods run, a band above the prompt and a `/okfpm` side panel with every bundle.

[^docs]: From the Claude Code plugin guide of the okfpm documentation.
