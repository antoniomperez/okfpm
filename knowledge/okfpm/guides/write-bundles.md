---
type: "Guide"
title: "Write bundles"
description: "Keep a repository's own OKF bundle next to its code, follow the writing rules and validate it."
tags:
  - "author"
  - "write"
  - "validate"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/guides/writing-bundles/"
    title: "okfpm documentation: Writing bundles"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:27:27Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# Write bundles

A repository can write its own bundles, published or local only, whether or not it consumes others.[^docs]

- `okfpm init --author wiki` lists `wiki` under `authored` in `.okf/okfpm.yaml`, creates a minimal `wiki/index.md` when there is none, and adds the writing rules to the okfpm block of `AGENTS.md` and `CLAUDE.md`.
- A bundle written in the project never lives in `.okf/` and is edited directly: it is its own source of truth.
- `okfpm validate wiki --strict` checks the structural rules; run it after every change and in CI.

The writing rules, from OKF v0.3:

- Only write what a source supports; mark unsettled content `status: draft`.
- Every concept has a `type`, a one-sentence `description` and `tags`.
- List origins in `sources` and cite them with footnotes whose label is a source id.
- Record authorship in `generated`, and never record a verification: only a person verifies, under their own id, with `verified: [{ by: "human:<id>", at: "<UTC time>" }]`. A verification older than `generated.at` does not count.
- `okfpm validate <directory> --require-reviewed` lists the concepts that still need a review.
- Keep unknown keys, the verification history and text written by people.
- Retire a concept with `status: deprecated` and `superseded_by`.

Publishing is optional: see [Publish bundles](publish-bundles.md).

[^docs]: From the Writing bundles guide of the okfpm documentation.
