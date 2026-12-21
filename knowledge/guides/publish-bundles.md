---
type: "Guide"
title: "Publish bundles"
description: "Publish an OKF bundle to any OCI registry with okfpm push, and log in from a laptop or from CI."
tags:
  - "publish"
  - "registry"
  - "ci"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/guides/publishing/"
    title: "okfpm documentation: Publishing to a registry"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:27:27Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# Publish bundles

`okfpm push <directory> <registry>/<repository>:<version>` validates, packs and publishes a bundle as an OCI artifact to any OCI registry.[^docs] With `x-okfpm-repository` in the root `index.md`, `okfpm push <directory> --tag <version>` is enough.

- Use a semver version as the tag, so consumers can depend on ranges.
- Archives are deterministic and annotations come only from the content, so the same bundle has the same digest under every tag.
- Never republish a version with different content: publish a new one.
- `--require-reviewed` publishes only when every concept has a current verification by a `human:` actor.
- [okfpm pack](../reference/cli/pack.md) writes the archive locally and [okfpm inspect](../reference/cli/inspect.md) shows what was published.

Credentials come from Docker's configuration (`docker login`, credential helpers such as `gcloud auth configure-docker` or `docker-credential-ecr-login`). In CI, set `OKFPM_REGISTRY_HOST`, `OKFPM_REGISTRY_USERNAME` and `OKFPM_REGISTRY_PASSWORD`; on GitHub Actions, the workflow token with `packages: write` pushes to `ghcr.io`. See [Environment variables](../reference/environment.md).

[^docs]: From the Publishing to a registry guide of the okfpm documentation.
