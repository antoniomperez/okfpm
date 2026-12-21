---
title: Write your own bundle
description: Keep your repository's own OKF bundle next to its code and validate it.
sidebar:
  order: 3
---

A repository can also write its own OKF knowledge, whether or not it installs bundles from others. A bundle you write lives in its own directory, such as `wiki/`, under version control.

## 1. Declare the bundle

```sh
okfpm init --author wiki
```

okfpm lists `wiki` under `authored` in `.okf/okfpm.yaml`, creates a minimal `wiki/index.md` and adds the rules to write the bundle to the okfpm block of `AGENTS.md` and `CLAUDE.md`.

```markdown title="wiki/index.md"
---
okf_version: "0.3"
title: "Wiki"
description: "OKF knowledge written in wiki/."
---
# Wiki
```

## 2. Write a concept

A Markdown file with a `type` in its frontmatter is a concept:

```markdown title="wiki/restart-the-api.md"
---
type: Playbook
title: Restart the API
description: Restart the API without dropping requests.
tags: [operations]
---
# Restart the API

Drain the instance first, then restart it.
```

## 3. Validate it

```sh
okfpm validate wiki --strict
```

Without `--strict`, problems are warnings. Run it after every change, in CI too.

Publishing is optional: a bundle can stay local forever. When you want to share it, [publish it to a registry](../../guides/publishing/).
