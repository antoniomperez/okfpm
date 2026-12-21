---
title: OKF bundles
description: What an Open Knowledge Format bundle is and how agents judge the knowledge in it.
---

An [Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format) (OKF) bundle is a directory of Markdown files with YAML frontmatter that documents data assets, metrics, policies and procedures for people and agents. okfpm follows version 0.3 of the specification.

## Structure

- The root `index.md` is the entry point. It is the only file whose frontmatter describes the bundle: `okf_version`, `title`, `description` and `license`.
- `index.md` and `log.md` are reserved names. A nested `index.md` lists its section and has no frontmatter.
- A Markdown file with a non-empty `type` in its frontmatter is a concept, such as a `Playbook`, a `Metric` or a `Decision`.
- Dot files are not part of the bundle, and links never leave it.

## Trust and freshness

A concept records where it comes from and who checked it, so an agent can judge it before relying on it:

- `sources` lists its origins, which footnotes cite.
- `generated` says which tool wrote it, and when.
- `verified` records who confirmed it. Only events at or after `generated.at` count: none makes it `unverified`, events from machines only `machine-confirmed`, an event from a person `human-reviewed`.
- `status` is `draft` or `deprecated`; absent means stable. A deprecated concept names its replacement in `superseded_by`.
- `stale_after` says when to check it again. A stale concept is not false, only due for a check.

The okfpm block of `AGENTS.md` tells agents to report the trust tier, status and freshness of every concept they rely on.

## Where okfpm fits

OKF defines the knowledge. okfpm moves it: it validates bundles, publishes them as [OCI artifacts](../../reference/artifact-format/), installs them as pinned dependencies and keeps the agent instructions of a repository in step.
