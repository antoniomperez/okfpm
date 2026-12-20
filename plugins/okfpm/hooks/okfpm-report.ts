import type {
  OkfpmAuthoredBundle,
  OkfpmBundleDetail,
  OkfpmProblem,
  OkfpmStatus,
  OkfpmUpdate,
} from '../types';

/**
 * Turns the `--json` output of the public `okfpm` command line interface into the status the
 * mod draws. It never touches the engine: the hooks run the commands and hand it their output.
 */
export class OkfpmReport {
  /**
   * The okfpm project file whose presence makes a directory an okfpm project.
   */
  public static readonly MANIFEST = '.okf/okfpm.yaml';

  /**
   * Where `npm` installs the okfpm package inside the plugin.
   */
  public static readonly BUNDLED_CLI = 'node_modules/okfpm/assets/bin/okfpm.mjs';

  /**
   * The command that runs okfpm: the CLI bundled in the plugin, or `okfpm` on the `PATH`.
   *
   * @param bundledCli the absolute path of the bundled CLI, or null when it is not installed
   */
  public static command(bundledCli: string | null): string[] {
    return bundledCli === null ? ['okfpm'] : ['node', bundledCli];
  }

  /**
   * Builds the status of a project.
   *
   * @param verify the standard output of `okfpm verify --json`
   * @param outdated the standard output of `okfpm outdated --json`, or null when it was not run
   * @param previous the last status, whose bundles and updates are kept when `outdated` was not run
   */
  public static status(
    verify: string,
    outdated: string | null,
    previous: OkfpmStatus | null
  ): OkfpmStatus {
    const problems = OkfpmReport.list<OkfpmProblem>(
      verify,
      'problems'
    ).map(({ name, message }) => ({ name, message }));
    if (outdated === null && previous !== null) {
      return { ...previous, problems };
    }
    const bundles =
      outdated === null
        ? null
        : OkfpmReport.listOrNull<OkfpmUpdate & { updateAvailable: boolean }>(
            outdated,
            'bundles'
          );
    return {
      bundles: bundles?.length ?? previous?.bundles ?? null,
      updates:
        bundles === null
          ? (previous?.updates ?? [])
          : bundles
              .filter((bundle) => bundle.updateAvailable)
              .map(({ name, current, wanted }) => ({
                name,
                current: current ?? null,
                wanted,
              })),
      problems,
    };
  }

  /**
   * The line the band draws for a status.
   *
   * @param status the project status
   */
  public static band(status: OkfpmStatus): {
    summary: string;
    detail: string;
    tone: 'warning' | 'update' | 'quiet';
  } {
    const summary =
      status.bundles === null
        ? 'okfpm'
        : `okfpm · ${status.bundles} bundle${status.bundles === 1 ? '' : 's'}`;
    if (status.problems.length > 0) {
      return {
        summary,
        detail: `changed: ${status.problems.map((problem) => problem.name).join(', ')} · restore with okfpm install --force`,
        tone: 'warning',
      };
    }
    if (status.updates.length > 0) {
      return {
        summary,
        detail: `update: ${status.updates
          .map(
            (bundle) => `${bundle.name} ${bundle.current ?? '-'} → ${bundle.wanted}`
          )
          .join(', ')} · /okfpm:update`,
        tone: 'update',
      };
    }
    return { summary, detail: 'up to date', tone: 'quiet' };
  }

  /**
   * Merges the reports of `okfpm list`, `okfpm outdated` and `okfpm verify` into one entry per
   * bundle, for the side panel.
   *
   * @param list the standard output of `okfpm list --json`
   * @param outdated the standard output of `okfpm outdated --json`, or null when it was not run
   * @param verify the standard output of `okfpm verify --json`
   * @param previous the last details, whose versions are kept when `outdated` was not run
   */
  public static details(
    list: string,
    outdated: string | null,
    verify: string,
    previous: readonly OkfpmBundleDetail[] | null
  ): OkfpmBundleDetail[] {
    const versions = new Map<
      string,
      { wanted: string | null; latest?: string | null; updateAvailable: boolean }
    >(
      outdated === null
        ? (previous ?? []).map((bundle) => [bundle.name, bundle])
        : 
      OkfpmReport.list<{
        name: string;
        wanted: string;
        latest?: string;
        updateAvailable: boolean;
      }>(outdated, 'bundles').map((bundle) => [bundle.name, bundle])
    );
    const changes = new Map(
      OkfpmReport.list<{
        name: string;
        changes?: Record<string, readonly string[]>;
      }>(verify, 'problems').map((problem) => [
        problem.name,
        Object.entries(problem.changes ?? {}).flatMap(([kind, paths]) =>
          paths.map((path) => `${kind} ${path}`)
        ),
      ])
    );
    return OkfpmReport.list<{
      name: string;
      requirement: string;
      state: OkfpmBundleDetail['state'];
      tag?: string;
      digest?: string;
      title?: string;
      description?: string;
    }>(list, 'bundles').map((bundle) => {
      const version = versions.get(bundle.name);
      return {
        name: bundle.name,
        requirement: bundle.requirement,
        state: bundle.state,
        tag: bundle.tag ?? null,
        digest: bundle.digest ?? null,
        title: bundle.title ?? null,
        description: bundle.description ?? null,
        wanted: version?.wanted ?? null,
        latest: version?.latest ?? null,
        updateAvailable: version?.updateAvailable ?? false,
        changes: changes.get(bundle.name) ?? [],
      };
    });
  }

  /**
   * The bundles the project writes itself, from `okfpm list --json`.
   *
   * @param list the standard output of `okfpm list --json`
   */
  public static authored(list: string): OkfpmAuthoredBundle[] {
    return OkfpmReport.list<{
      directory: string;
      title?: string;
      description?: string;
    }>(list, 'authored').map((bundle) => ({
      directory: bundle.directory,
      title: bundle.title ?? null,
      description: bundle.description ?? null,
    }));
  }

  /**
   * The headline of the side panel: how many bundles and whether any needs attention.
   *
   * @param bundles the bundles of the project
   */
  public static panelSummary(
    bundles: readonly OkfpmBundleDetail[],
    authored: readonly OkfpmAuthoredBundle[] = []
  ): {
    text: string;
    tone: 'warning' | 'update' | 'ok';
  } {
    const written =
      authored.length === 0 ? '' : `, ${authored.length} written here`;
    const count = `${bundles.length} installed${written}`;
    const attention = bundles.filter((bundle) => bundle.state !== 'intact');
    if (attention.length > 0) {
      return {
        text: `${count} · ${attention.length} need${attention.length === 1 ? 's' : ''} attention`,
        tone: 'warning',
      };
    }
    const updates = bundles.filter((bundle) => bundle.updateAvailable).length;
    if (updates > 0) {
      return {
        text: `${count} · ${updates} update${updates === 1 ? '' : 's'} available`,
        tone: 'update',
      };
    }
    return { text: `${count} · all up to date`, tone: 'ok' };
  }

  /**
   * What the side panel draws for one bundle: a card with its state, its fields and the action
   * that fixes it.
   *
   * @param bundle the bundle
   */
  public static panelCard(bundle: OkfpmBundleDetail): {
    status: string;
    tone: 'warning' | 'update' | 'ok';
    heading: string | null;
    fields: { label: string; value: string }[];
    changes: string[];
    action: string | null;
  } {
    const separator = bundle.requirement.lastIndexOf(':');
    const fields = [
      { label: 'source', value: bundle.requirement.slice(0, separator) },
      { label: 'range', value: bundle.requirement.slice(separator + 1) },
    ];
    if (bundle.latest !== null) {
      fields.push({
        label: 'latest',
        value:
          bundle.wanted !== null && bundle.latest !== bundle.wanted
            ? `${bundle.latest} (outside the range)`
            : bundle.latest,
      });
    }
    if (bundle.digest !== null) {
      fields.push({
        label: 'digest',
        value: `${bundle.digest.slice(0, 'sha256:'.length + 12)}…`,
      });
    }
    const heading =
      bundle.title === null
        ? bundle.description
        : bundle.description === null
          ? bundle.title
          : `${bundle.title} — ${bundle.description}`;
    const changes = bundle.changes.map((change) => {
      const [kind = '', ...path] = change.split(' ');
      const mark = kind === 'added' ? '+' : kind === 'removed' ? '-' : '~';
      return `${mark} ${path.join(' ')}`;
    });
    const card = { heading, fields, changes };
    if (bundle.state === 'modified') {
      return {
        ...card,
        status: 'modified',
        tone: 'warning',
        action: 'Restore it with okfpm install --force',
      };
    }
    if (bundle.state === 'missing' || bundle.state === 'not-locked') {
      return {
        ...card,
        status: bundle.state === 'missing' ? 'missing' : 'not locked',
        tone: 'warning',
        action: 'Install it with okfpm install',
      };
    }
    if (bundle.updateAvailable) {
      return {
        ...card,
        status: `update → ${bundle.wanted ?? ''}`,
        tone: 'update',
        action: 'Update it with /okfpm:update',
      };
    }
    return { ...card, status: 'up to date', tone: 'ok', action: null };
  }

  private static list<TItem>(stdout: string, field: string): TItem[] {
    return OkfpmReport.listOrNull<TItem>(stdout, field) ?? [];
  }

  private static listOrNull<TItem>(
    stdout: string,
    field: string
  ): TItem[] | null {
    try {
      const document = JSON.parse(stdout) as Record<string, unknown> | null;
      const value = document?.[field];
      return Array.isArray(value) ? (value as TItem[]) : null;
    } catch {
      return null;
    }
  }
}
