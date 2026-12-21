---
title: JSON output
description: The --json reports of okfpm, a versioned contract for tools and scripts.
sidebar:
  order: 3
---

`validate`, `inspect`, `install`, `outdated`, `list` and `verify` accept `--json`. Every report is a JSON object that starts with `schemaVersion`:

```json
{
  "schemaVersion": 1,
  "valid": true,
  "problems": []
}
```

Within a schema version, fields may be added but never renamed or removed. Tools should ignore fields they do not know.

## Reports

| Command | Fields besides `schemaVersion` |
|---|---|
| `validate --json` | `valid`, `concepts` (the number of concepts), `issues`, each with `path`, `rule` and `message`, and `trust`, each concept with its `path` and its `tier`: `unverified`, `machine-confirmed` or `human-reviewed` |
| `inspect --json` | `reference`, pinned to the manifest digest, and `manifest`, the OCI manifest |
| `install --json` | `installed`, `unchanged` and `removed`, lists of bundle names |
| `outdated --json` | `bundles`, each with `name`, `requirement`, `current`, `wanted`, `latest` and `updateAvailable` |
| `list --json` | `bundles`, each with `name`, `requirement`, `state` (`intact`, `modified`, `missing` or `not-locked`), `reference`, `tag`, `digest`, `title` and `description`; and `authored`, each with `directory`, `title` and `description` |
| `verify --json` | `valid` and `problems`, each with `name`, `message` and, for a modified bundle, `changes` with `modified`, `added` and `removed` paths |

Fields without a value, such as `current` for a bundle that is not locked, are left out.

## Exit codes

Commands exit with `0` on success and `1` on failure, with the reason on a line of standard error that starts with `error:`. `verify` fails when there is a problem and `validate --strict` when there is an issue; `outdated` always exits with `0`.
