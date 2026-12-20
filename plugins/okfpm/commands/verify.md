---
description: Check that the installed OKF bundles are unmodified
allowed-tools: Bash(okfpm verify:*)
---

Check that the OKF bundles of this repository are installed and unmodified.

1. Run `okfpm verify`.
2. If it passes, say that every installed bundle matches `.okf/okfpm.lock`.
3. If it fails, list each bundle and the files that were modified, added or removed. Explain that the bundles are read-only copies whose source of truth is their registry, and offer to run `okfpm install --force`, which restores them and discards the local changes. Run it only if the user agrees.