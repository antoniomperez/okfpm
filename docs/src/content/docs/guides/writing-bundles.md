---
title: Writing bundles
description: Write a repository's own OKF bundle with okfpm init --author and the rules agents follow.
sidebar:
  order: 2
---

A bundle you write is the source of truth of its knowledge: you edit it directly, review it like code and validate it in CI. It never lives inside `.okf/`, which only holds installed bundles.

## Declare it

```sh
okfpm init --author wiki
okfpm init --author docs/handbook
```

Each directory is listed under `authored` in `.okf/okfpm.yaml`. okfpm creates a minimal root `index.md` in a directory that has none and keeps an existing one as it is. Running `init` again keeps what the project already declares.

```yaml title=".okf/okfpm.yaml"
bundles: {}
authored:
  - docs/handbook
  - wiki
agentsFiles:
  - AGENTS.md
```

`.okf/index.md` lists the bundles written in the project next to the installed ones, so agents have a single entry point.

## Rules for agents

The okfpm block of `AGENTS.md` and `CLAUDE.md` follows the roles of the project. A project that consumes bundles gets the rules to read them; a project that writes bundles gets the rules to write them; a project that does both gets both. The writing rules follow the OKF v0.3 specification:

- Only write what a source supports, and mark content that is not settled as `status: draft`.
- Give every concept a `type`, a one-sentence `description` and `tags`.
- List origins in `sources` and cite them with footnotes whose label is a source id.
- Record authorship in `generated`.
- Never record a verification: only a person verifies content, under their own id.
- Keep unknown keys, the verification history and text written by people.
- Retire a concept with `status: deprecated` and `superseded_by`.

## Validate

```sh
okfpm validate wiki --strict
```

`validate` checks the structural rules of OKF: only the root `index.md` has frontmatter, `index.md` and `log.md` are reserved, every concept has a `type`, links stay inside the bundle and lead somewhere. Problems are warnings, and `--strict` turns them into a failure.

When the bundle is ready to share, [publish it](../publishing/).
