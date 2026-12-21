---
type: "Concept"
title: "OKF bundles"
description: "What an Open Knowledge Format bundle is, how its trust and freshness are judged and where okfpm fits."
tags:
  - "okf"
  - "trust"
  - "freshness"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/concepts/okf-bundles/"
    title: "okfpm documentation: OKF bundles"
  - id: "spec"
    resource: "https://github.com/open-knowledge-format/open-knowledge-format"
    title: "Open Knowledge Format specification"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# OKF bundles

An OKF bundle is a directory of Markdown files with YAML frontmatter that documents data assets, metrics, policies and procedures for people and agents.[^spec] okfpm follows version 0.3.

- Only the root `index.md` has frontmatter that describes the bundle; `index.md` and `log.md` are reserved.
- A file with a non-empty `type` is a concept.
- Dot files are not part of the bundle and links never leave it.

The trust tier of a concept counts only `verified` events at or after `generated.at`: none is `unverified`, machine events only are `machine-confirmed`, an event from a `human:` actor is `human-reviewed`. An absent `status` means stable; `deprecated` points to `superseded_by`; past `stale_after` a concept is due for a check, not false.

okfpm moves the knowledge: it validates bundles, publishes them as OCI artifacts and installs them as pinned dependencies.[^docs]

[^spec]: From the Open Knowledge Format specification.
[^docs]: From the OKF bundles page of the okfpm documentation.
