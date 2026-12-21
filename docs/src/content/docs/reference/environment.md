---
title: Environment variables
description: The environment variables okfpm reads.
sidebar:
  order: 4
---

| Variable | What it does |
|---|---|
| `OKFPM_REGISTRY_HOST` | The registry the next two variables log in to, such as `ghcr.io` |
| `OKFPM_REGISTRY_USERNAME` | The user name for `OKFPM_REGISTRY_HOST`. Defaults to `okfpm` |
| `OKFPM_REGISTRY_PASSWORD` | The password or token for `OKFPM_REGISTRY_HOST` |
| `OKFPM_CACHE_DIR` | The directory of the download cache |
| `XDG_CACHE_HOME` | When `OKFPM_CACHE_DIR` is unset, the cache is `$XDG_CACHE_HOME/okfpm`, else `~/.cache/okfpm` |
| `DOCKER_CONFIG` | The directory of Docker's `config.json`, which holds the registry credentials. Defaults to `~/.docker` |

okfpm looks for a registry credential in the `OKFPM_REGISTRY_*` variables first, then in Docker's configuration.
