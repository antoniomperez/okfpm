---
description: Update the OKF bundles of this repository with okfpm
argument-hint: "[bundle names...]"
allowed-tools: Bash(okfpm update:*)
---

Update the OKF bundles of this repository with okfpm.

1. Run `okfpm update $ARGUMENTS`. Without arguments it updates every bundle within the ranges of `.okf/okfpm.yaml`; with names, only those bundles.
2. Report which bundles changed version. When none changed, say that every bundle is already at the newest version its range allows.
3. If okfpm refuses because a bundle was modified locally, show the changed files and ask the user before running `okfpm update --force`, which discards the changes.

Remind the user to commit `.okf/okfpm.lock` and `.okf/index.md` when they changed.