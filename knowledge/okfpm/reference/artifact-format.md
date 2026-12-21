---
type: "Reference"
title: "Artifact format"
description: "How okfpm stores an OKF bundle as an OCI artifact: media types, annotations and the archive."
tags:
  - "oci"
  - "artifact"
  - "digest"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/reference/artifact-format/"
    title: "okfpm documentation: Artifact format"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# Artifact format

A bundle is an OCI image manifest with the empty config and one layer.[^docs]

| Part | Value |
|---|---|
| `artifactType` | `application/vnd.okfpm.bundle.v1` |
| Layer | `application/vnd.okfpm.bundle.layer.v1.tar+gzip`, titled `bundle.tar.gz` |
| Config | `application/vnd.oci.empty.v1+json` |

The annotations come only from the root `index.md`: `org.opencontainers.image.title`, `org.opencontainers.image.description`, `org.opencontainers.image.licenses` and `dev.okfpm.okf.version`. The archive is deterministic, with sorted entries, fixed owners, modes and times, and no gzip timestamp, so the same content always has the same digest.

[^docs]: From the Artifact format reference of the okfpm documentation.
