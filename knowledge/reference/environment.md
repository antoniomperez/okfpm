---
type: "Reference"
title: "Environment variables"
description: "The environment variables okfpm reads for registry credentials and the download cache."
tags:
  - "environment"
  - "credentials"
  - "cache"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/environment/"
    title: "okfpm documentation: Environment variables"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# Environment variables

| Variable | What it does |
|---|---|
| `OKFPM_REGISTRY_HOST` | The registry the next two variables log in to |
| `OKFPM_REGISTRY_USERNAME` | The user name for that registry; defaults to `okfpm` |
| `OKFPM_REGISTRY_PASSWORD` | The password or token for that registry |
| `OKFPM_CACHE_DIR` | The download cache; else `$XDG_CACHE_HOME/okfpm`, else `~/.cache/okfpm` |
| `DOCKER_CONFIG` | The directory of Docker's `config.json`; defaults to `~/.docker` |

okfpm looks for a credential in the `OKFPM_REGISTRY_*` variables first, then in Docker's configuration.[^docs]

[^docs]: From the Environment variables reference of the okfpm documentation.
