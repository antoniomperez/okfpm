---
type: "Reference"
title: "Project files"
description: "The files okfpm keeps in .okf/ and in the agent instruction files of a repository."
tags:
  - "okfpm.yaml"
  - "okfpm.lock"
  - "project"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/project-files/"
    title: "okfpm documentation: Project files"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# Project files

| File | Content | Versioned |
|---|---|---|
| `.okf/okfpm.yaml` | `bundles` (name to requirement), `authored` (directories written in the project) and `agentsFiles` | yes |
| `.okf/okfpm.lock` | `lockfileVersion: 1` and, per bundle, `requirement`, `reference` (tag and manifest digest), `archive` (layer digest), `content` (digest of the files), `title` and `description` | yes |
| `.okf/index.md` | Generated list of the installed bundles and the ones written in the project | yes |
| `.okf/.gitignore` | Generated; ignores everything in `.okf/` but the four files above | yes |
| `.okf/<bundle>/` | An installed bundle, read-only | no |

Each agent instruction file gets a block between `<!-- okfpm:begin … -->` and `<!-- okfpm:end -->`; okfpm rewrites only that block.[^docs] A bundle whose `requirement` in the lock no longer matches `okfpm.yaml` counts as not locked.

[^docs]: From the Project files reference of the okfpm documentation.
