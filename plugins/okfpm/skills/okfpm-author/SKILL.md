---
name: okfpm-author
description: Write, validate and optionally publish an Open Knowledge Format (OKF) bundle that a repository keeps itself, such as a wiki/ knowledge base, with okfpm init --author, okfpm validate, pack, push and inspect, including registry credentials and publishing from CI. Use when the user wants to create or edit the OKF knowledge of their own repository, or to release, publish or version an OKF bundle.
---

# Write and publish an OKF bundle

A repository can write its own Open Knowledge Format (OKF) v0.3 bundles, whether or not it also installs bundles from others. A bundle it writes lives in its own directory, such as `wiki/`, under version control, and is its source of truth. Publishing it to an OCI registry is optional: a bundle can stay local.

## Declare the bundle

Run `okfpm init --author <directory>`, for example `okfpm init --author wiki`. It works in a new repository and in one that already uses okfpm.

- It adds the directory to `authored` in `.okf/okfpm.yaml`, and lists the bundle in `.okf/index.md` next to the installed ones.
- It creates a minimal root `index.md` with `okf_version`, `title` and `description` when the directory has none; edit the title and description so they say what the bundle covers.
- It adds the rules to write the bundle to the okfpm block of `AGENTS.md` and `CLAUDE.md`. Follow them.

Never put a bundle you write inside `.okf/`: that directory holds the installed bundles, which are read-only copies ignored by git.

## Write the knowledge

Follow the OKF specification; the `okf` plugin explains it in depth. The rules that matter most:

- Only write what a source supports. Never invent numbers, URLs, owners or policies: leave a fact out or ask the user. Content that is not settled gets `status: draft`.
- Every concept has a non-empty `type` (reuse the types the bundle already uses), a one-sentence `description` and `tags` as a YAML list. Quote timestamps and values that look like numbers or booleans.
- List origins in `sources` (`id`, `resource`, `title`) and cite claims with footnotes whose label is a `sources[].id`.
- On every concept you create or change in meaning, set `generated: { by: "<tool>/<model>", at: "<UTC RFC 3339 time>" }`.
- Never record a verification: only a person verifies content, under their own `human:<id>`. Never write a `verified` entry or infer an id. Tell the user what is unverified.
- Keep unknown keys, the `verified` history and text written by people.
- Standard Markdown links only: relative paths in the body, a leading `/` in path fields. Link only to concepts that exist.
- Lowercase file names. `index.md` and `log.md` are reserved: only the root `index.md` has frontmatter. To retire a concept, set `status: deprecated` and `superseded_by` and keep the file.
- Before creating more than 10 files, show the planned tree to the user.

## Validate

Run `okfpm validate --strict <directory>` after every change and fix every error and warning. Without `--strict`, problems are warnings.

## Publish (optional)

okfpm packs a bundle into a deterministic OCI artifact and publishes it to any OCI registry: GitHub Container Registry, Docker Hub, Google Artifact Registry, Amazon ECR, Azure Container Registry or a self-hosted registry.

1. `okfpm pack <directory> -o bundle.tgz` writes the archive to inspect it locally. The same bundle always gives the same archive and digest.
2. `okfpm push <directory> <registry>/<repository>:<version>` validates, packs and publishes. Use a semver version as the tag, such as `1.4.0`, so consumers can depend on ranges. `x-okfpm-repository: <registry>/<repository>` in the root `index.md` sets the default repository.
3. `okfpm inspect <reference>` shows what was published without downloading it.

The manifest only holds content-derived annotations, so the same bundle has the same digest under every tag. Tags can be moved; the digest that `okfpm push` prints never changes. Never republish an existing version with different content: publish a new version.

## Credentials

Log in with `docker login <registry>` or a credential helper such as `gcloud auth configure-docker` or `docker-credential-ecr-login`. In CI, set `OKFPM_REGISTRY_HOST`, `OKFPM_REGISTRY_USERNAME` and `OKFPM_REGISTRY_PASSWORD`; on GitHub Actions, the workflow `GITHUB_TOKEN` with `packages: write` can push to `ghcr.io`.

## Release from CI

Publish from CI on a version tag of the repository: run `okfpm validate --strict <directory>`, then `okfpm push <directory> <registry>/<repository>:<version>`.
