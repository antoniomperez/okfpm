---
title: Project files
description: The files okfpm keeps in .okf/ and in the agent instruction files of a repository.
sidebar:
  order: 2
---

```
.okf/
├── .gitignore      generated, versioned
├── index.md        generated, versioned
├── okfpm.lock      written by okfpm, versioned
├── okfpm.yaml      yours, versioned
└── <bundle>/       installed, read-only, ignored by git
```

## `okfpm.yaml`

What the project consumes and writes. You edit it, or let `okfpm add`, `okfpm remove` and `okfpm init` do it.

| Key | Content |
|---|---|
| `bundles` | Map of bundle names to requirements, `<registry>/<repository>:<range or tag>` |
| `authored` | Directories of the bundles the project writes itself, relative to the root. Left out when there are none |
| `agentsFiles` | Agent instruction files okfpm keeps a block in. `init` uses `AGENTS.md` and `CLAUDE.md`, those that exist, or both |

A bundle name uses lowercase letters, digits, `.`, `_` and `-`. An authored directory must be inside the project and outside `.okf/`.

## `okfpm.lock`

What `okfpm install` resolved, so every machine installs the same bytes. okfpm writes it; commit it.

```yaml title=".okf/okfpm.lock"
lockfileVersion: 1
bundles:
  runbooks:
    requirement: ghcr.io/acme/runbooks:^1.2
    reference: ghcr.io/acme/runbooks:1.2.3@sha256:4f1c…
    archive: sha256:9b02…
    content: sha256:77ad…
    title: Acme runbooks
    description: How to operate the Acme services.
```

| Field | Content |
|---|---|
| `requirement` | The requirement it was resolved from. When it no longer matches `okfpm.yaml`, the bundle counts as not locked |
| `reference` | The tag and the manifest digest that were installed |
| `archive` | The digest of the bundle layer |
| `content` | A digest of the extracted files, which `okfpm verify` compares with the files on disk |
| `title`, `description` | From the root `index.md` of the bundle |

## Generated files

- `.okf/index.md` lists the installed bundles and the bundles written in the project. It is the entry point for agents.
- `.okf/.gitignore` ignores everything in `.okf/` but the four files above. okfpm owns the whole file and never edits the `.gitignore` of the repository.
- Each agent instruction file gets a block between `<!-- okfpm:begin … -->` and `<!-- okfpm:end -->`. okfpm rewrites only that block and keeps the rest of the file.

Run `okfpm install` to write the generated files again; never edit them by hand.
