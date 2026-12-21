---
title: Publishing to a registry
description: Pack and publish an OKF bundle to any OCI registry, from a laptop or from CI.
sidebar:
  order: 3
---

okfpm publishes a bundle as an OCI artifact, so any OCI registry can store it: GitHub Container Registry, Docker Hub, Google Artifact Registry, Amazon ECR, Azure Container Registry or a self-hosted `registry:2`.

## Publish

```sh
okfpm push wiki ghcr.io/acme/wiki:1.4.0
```

`push` validates the bundle, packs it and uploads it. Use a semver version as the tag, so consumers can depend on ranges. To skip the reference, set the repository in the root `index.md`:

```markdown title="wiki/index.md"
---
okf_version: "0.3"
title: "Acme wiki"
description: "How Acme runs its services."
x-okfpm-repository: ghcr.io/acme/wiki
---
```

```sh
okfpm push wiki --tag 1.4.0
```

To publish only knowledge a person reviewed, add `--require-reviewed`: `push` then refuses a bundle with a concept that has no current verification by a `human:` actor. See [Review before publishing](../writing-bundles/#review-before-publishing).

## Inspect before or after

| Command | What it does |
|---|---|
| `okfpm pack wiki -o wiki.okf.tgz` | Writes the archive locally |
| `okfpm inspect ghcr.io/acme/wiki:1.4.0` | Shows what was published, without downloading it |
| `okfpm pull ghcr.io/acme/wiki:1.4.0 out/` | Downloads and extracts a bundle |

Archives are deterministic: the same bundle always gives the same archive and digest, and the manifest only holds annotations taken from the content. Publishing `1.4.0` and `latest` from the same content creates one artifact with two tags. Never republish a version with different content: publish a new version instead.

## Credentials

okfpm reads Docker's configuration (`~/.docker/config.json`, or `$DOCKER_CONFIG/config.json`): credential helpers, the credential store and inline `auths`. Log in the way each registry documents:

| Registry | Log in with |
|---|---|
| GitHub Container Registry | `docker login ghcr.io` with a token that can write packages |
| Docker Hub | `docker login` |
| Google Artifact Registry | `gcloud auth configure-docker <region>-docker.pkg.dev` |
| Amazon ECR | `aws ecr get-login-password \| docker login --username AWS --password-stdin <account>.dkr.ecr.<region>.amazonaws.com`, or `docker-credential-ecr-login` |
| Azure Container Registry | `az acr login --name <registry>` |

In CI, set `OKFPM_REGISTRY_HOST`, `OKFPM_REGISTRY_USERNAME` and `OKFPM_REGISTRY_PASSWORD` instead. See [Environment variables](../../reference/environment/).

## From GitHub Actions

```yaml title=".github/workflows/publish-knowledge.yml"
on:
  push:
    tags: ['v*']
permissions:
  contents: read
  packages: write
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: actions/setup-node@v5
        with:
          node-version: 22
      - run: npx okfpm validate wiki --strict
      - run: npx okfpm push wiki "ghcr.io/${{ github.repository }}:${GITHUB_REF_NAME#v}" --require-reviewed
        env:
          OKFPM_REGISTRY_HOST: ghcr.io
          OKFPM_REGISTRY_USERNAME: ${{ github.actor }}
          OKFPM_REGISTRY_PASSWORD: ${{ secrets.GITHUB_TOKEN }}
```
