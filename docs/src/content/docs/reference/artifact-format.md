---
title: Artifact format
description: How okfpm stores an OKF bundle as an OCI artifact.
sidebar:
  order: 5
---

A published bundle is an OCI image manifest with one layer, the bundle as a gzipped tar archive, and the empty config.

| Part | Media type |
|---|---|
| Manifest | `application/vnd.oci.image.manifest.v1+json` |
| `artifactType` | `application/vnd.okfpm.bundle.v1` |
| Config | `application/vnd.oci.empty.v1+json` |
| Layer | `application/vnd.okfpm.bundle.layer.v1.tar+gzip`, titled `bundle.tar.gz` |

## Annotations

The manifest carries annotations taken from the frontmatter of the root `index.md`, and nothing else, so the same content always gives the same manifest digest whatever tag it is pushed under.

| Annotation | From |
|---|---|
| `org.opencontainers.image.title` | `title` |
| `org.opencontainers.image.description` | `description` |
| `org.opencontainers.image.licenses` | `license` |
| `dev.okfpm.okf.version` | `okf_version` |

## Archive

The archive is deterministic: files are sorted, owners, modes and times are fixed, and gzip writes no timestamp. Dot files are left out, and so are symlinks that leave the bundle.

Any tool that speaks the OCI distribution API can copy a bundle between registries, such as `oras copy` or `crane copy`.
