---
title: Claude Code plugin
description: Install the okfpm plugin for Claude Code, which keeps installed bundles read-only and shows them in a side panel.
sidebar:
  order: 4
---

The okfpm plugin brings the bundles of a repository into Claude Code. It does nothing outside repositories with `.okf/okfpm.yaml`.

## Install

```sh
claude plugin marketplace add antoniomperez/okfpm
claude plugin install okfpm@okfpm
```

The plugin ships the okfpm CLI of its own version, and depends on the official `okf` plugin, which explains the Open Knowledge Format to Claude.

## What it does

| When | What happens |
|---|---|
| A session starts or resumes | `okfpm install --frozen-lockfile` makes sure every bundle of the lock is there |
| Claude edits a file below `.okf/<bundle>/` | The edit is refused: installed bundles are read-only copies of their registry |
| Claude stops | `okfpm verify` checks the bundles and, once, asks Claude to restore a modified one with `okfpm install --force` |

Bundles written in the project are never protected: they are yours to edit.

## Skills and commands

- The `okfpm-consume` skill explains how to install, read, update and verify bundles.
- The `okfpm-author` skill explains how to write, validate and publish the repository's own bundle.
- `/okfpm:add`, `/okfpm:update` and `/okfpm:verify` run the matching command.

## The okfpm panel

Where Claude Code runs plugin mods, a quiet band above the prompt shows how many bundles the project has and whether any has an update or local changes. `/okfpm` opens a side panel with every bundle: the ones written in the project, and the installed ones with their version, range, newest release, digest, local changes and what to do next. A refused edit shows as a short dim row instead of an error.
