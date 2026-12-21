---
type: "Reference"
title: "JSON output"
description: "The --json reports of okfpm and their exit codes, a versioned contract for tools."
tags:
  - "json"
  - "automation"
  - "contract"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/json-output/"
    title: "okfpm documentation: JSON output"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:35:06Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# JSON output

Every `--json` report starts with `"schemaVersion": 1`. Fields may be added within a version, never renamed or removed; fields without a value are left out.[^docs]

| Command | Fields |
|---|---|
| `validate` | `valid`, `concepts`, `issues` (`path`, `rule`, `message`), `trust` (`path`, `tier`) |
| `inspect` | `reference`, `manifest` |
| `install` | `installed`, `unchanged`, `removed` |
| `outdated` | `bundles` (`name`, `requirement`, `current`, `wanted`, `latest`, `updateAvailable`) |
| `list` | `bundles` (`name`, `requirement`, `state`, `reference`, `tag`, `digest`, `title`, `description`), `authored` (`directory`, `title`, `description`) |
| `verify` | `valid`, `problems` (`name`, `message`, `changes` with `modified`, `added`, `removed`) |

Commands exit with 0 on success and 1 on failure, with the reason on a standard error line that starts with `error:`. `outdated` always exits with 0.

[^docs]: From the JSON output reference of the okfpm documentation.
