---
description: Add an OKF bundle to this repository with okfpm
argument-hint: <registry>/<repository>:<range or tag> [--name <name>]
allowed-tools: Bash(okfpm init:*), Bash(okfpm add:*)
---

Add the OKF bundle `$ARGUMENTS` to this repository with okfpm.

1. If `.okf/okfpm.yaml` does not exist, run `okfpm init` first.
2. Run `okfpm add $ARGUMENTS`. The argument is `<registry>/<repository>:<range or tag>`, optionally followed by `--name <name>`; if it has no version, ask the user which version or range to use instead of guessing.
3. Report the bundle and version that were installed, and remind the user to commit `.okf/okfpm.yaml`, `.okf/okfpm.lock` and `.okf/index.md`.

If okfpm fails because of credentials, tell the user to run `docker login <registry>`. Never edit files under `.okf/<bundle>/`.