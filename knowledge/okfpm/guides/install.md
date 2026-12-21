---
type: "Guide"
title: "Install okfpm"
description: "Install the okfpm CLI with npm, pnpm, Yarn or Bun, or run it without installing it."
tags:
  - "install"
  - "getting-started"
sources:
  - id: "docs"
    resource: "https://antoniomperez.github.io/okfpm/getting-started/install/"
    title: "okfpm documentation: Install"
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-12-21T20:11:33Z"
verified:
  - by: "human:antonio-marquez"
    at: "2026-12-21T20:50:48Z"
---
# Install okfpm

okfpm is a single Node.js executable with no runtime dependencies and needs Node.js 22.12 or later.[^docs]

| Package manager | Development dependency | Without installing |
|---|---|---|
| npm | `npm install --save-dev okfpm` | `npx okfpm` |
| pnpm | `pnpm add --save-dev okfpm` | `pnpm dlx okfpm` |
| Yarn | `yarn add --dev okfpm` | `yarn dlx okfpm` |
| Bun | `bun add --dev okfpm` | `bunx okfpm` |

To install it globally: `npm install --global okfpm`. In Claude Code, the [okfpm plugin](claude-code.md) ships its own okfpm.

[^docs]: From the Install page of the okfpm documentation.
