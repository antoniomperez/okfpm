import { OkfLayout } from './okf-layout.js';

/**
 * The roles a project has towards OKF knowledge, which decide the rules its agent instructions carry.
 */
export interface ProjectRoles {
  /**
   * Whether the project consumes bundles installed by okfpm.
   */
  readonly consumes: boolean;

  /**
   * The directories of the bundles the project writes itself, relative to the project root.
   */
  readonly authored: readonly string[];
}

/**
 * Composes the okfpm block of the agent instruction files (`AGENTS.md`, `CLAUDE.md`): one section
 * with the rules to read installed bundles, one with the rules to write the project's own bundles,
 * each present only when the project has that role. The rules follow the OKF v0.3 specification and
 * are written for any agent.
 */
export class AgentInstructions {
  /**
   * The lines of the block.
   *
   * @param roles what the project consumes and writes
   */
  public lines(roles: ProjectRoles): string[] {
    const index = `${OkfLayout.DIRECTORY}/${OkfLayout.INDEX}`;
    return [
      '## OKF knowledge',
      '',
      `This project keeps Open Knowledge Format (OKF) v0.3 bundles, managed with okfpm. Start from \`${index}\`, which lists every bundle of the project, then follow the \`index.md\` of each bundle. A Markdown file with a non-empty \`type\` in its frontmatter is a concept.`,
      ...(roles.consumes || roles.authored.length === 0
        ? this.installedSection()
        : []),
      ...(roles.authored.length > 0
        ? this.authoredSection(roles.authored)
        : []),
    ];
  }

  private installedSection(): string[] {
    const directory = OkfLayout.DIRECTORY;
    return [
      '',
      '### Installed bundles',
      '',
      `The bundles under \`${directory}/<bundle>/\` are installed by okfpm from a registry.`,
      '',
      '- Answer from the bundles. When they do not cover a question, say so, and label anything else as general knowledge.',
      '- For every concept you rely on, report its trust tier, its `status` and its freshness. The tier counts only `verified` events at or after `generated.at`: none is `unverified`, events from non-`human:` actors only is `machine-confirmed`, an event from a `human:` actor is `human-reviewed`. An absent `status` means stable. A concept is stale once `stale_after` has passed: check it again, it is not false.',
      '- Never present a `deprecated` concept as current: follow `superseded_by` to its replacement. Say when a concept is a `draft`.',
      '- When concepts disagree, prefer the current one, then the higher trust tier, then the one that is not stale, then the later `generated.at`, and tell the user which one you chose.',
      '- Cite the `sources` entry (its `title` and `resource`) behind every footnote you rely on.',
      '- When an Attested Computation defines a value, never write your own query for it: supply its parameters and run its executor exactly as the bundle gives it.',
      `- Installed bundles are read-only copies whose source of truth is the registry recorded in \`${directory}/${OkfLayout.LOCK}\`. Never edit files under \`${directory}/<bundle>/\`: changes belong in the repository that publishes the bundle.`,
      '- Run `okfpm install` when bundles are missing, `okfpm verify` to check that they are unmodified and `okfpm outdated` to find newer versions.',
    ];
  }

  private authoredSection(authored: readonly string[]): string[] {
    const directories = authored
      .map((directory) => `\`${directory}/\``)
      .join(', ');
    return [
      '',
      '### Bundles written in this project',
      '',
      `${directories} ${authored.length === 1 ? 'is an OKF bundle' : 'are OKF bundles'} written in this project, which ${authored.length === 1 ? 'is its' : 'are their'} source of truth: edit ${authored.length === 1 ? 'it' : 'them'} directly. The root \`index.md\` of each bundle describes its sections and the concept types they use.`,
      '',
      '- Only write what a source supports. Never invent numbers, URLs, owners or policies: when a fact has no source, leave it out or ask the user. Content that is not settled gets `status: draft`.',
      '- Frontmatter: every concept has a non-empty `type` (reuse the types the bundle already uses), a one-sentence `description` and `tags` as a YAML list. Quote timestamps and values that look like numbers or booleans. Leave `status` out for settled content: absent means stable.',
      '- Provenance: list the origins in `sources`, each with `id`, `resource` and `title`, and cite claims with footnotes whose label is a `sources[].id`, never numbered footnotes such as `[^1]`.',
      '- Authorship: on every concept you create or change in meaning, set `generated: { by: "<tool>/<model>", at: "<UTC RFC 3339 time>" }`.',
      '- Never record a verification. Only a person verifies content, recording it themselves under their own id (`human:<id>`). Never write a `verified` entry and never infer an id from the machine, the login or the git configuration. Tell the user which content is unverified and that verifying it is theirs to do.',
      '- Keep what you do not own: unknown keys, the `verified` history and text written by people. A change in meaning needs a new verification: tell the user.',
      '- Links: standard Markdown links only. In the body, use paths relative to the file; in path fields (`resource`, `sources[].resource`, `superseded_by`), use a leading `/` from the bundle root. Link only to concepts that exist.',
      '- Files: lowercase names, never two paths that differ only by case. `index.md` and `log.md` are reserved: only the root `index.md` has frontmatter and `log.md` never has it. Index entries are `* [Title](path) - description`; log entries are `## YYYY-MM-DD` sections, newest first.',
      '- To retire a concept, keep its file and set `status: deprecated` and `superseded_by`.',
      '- Before creating more than 10 files at once, show the planned tree to the user.',
      `- After every change, run \`okfpm validate --strict <directory>\` and fix every error and warning. Publishing is optional: \`okfpm push <directory> <registry>/<repository>:<version>\` shares a bundle through a registry.`,
    ];
  }
}
