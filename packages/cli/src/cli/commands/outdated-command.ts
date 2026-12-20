import { Command } from 'commander';
import { OutdatedBundle } from '../../project/project-installer.js';
import { JsonReport } from '../json-report.js';
import { ProjectOptions } from '../project-services.js';
import { ProjectCommand } from './project-command.js';

/**
 * Options of the {@link OutdatedCommand}.
 */
export interface OutdatedOptions extends ProjectOptions {
  /**
   * Print every bundle as JSON.
   */
  readonly json?: boolean;
}

/**
 * `okfpm outdated`: lists the bundles that `okfpm update` would change and the newest versions
 * of their repositories, without changing the project. It succeeds whether or not updates exist.
 */
export class OutdatedCommand extends ProjectCommand<OutdatedOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'outdated';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description =
    'List the bundles with newer versions in their registry';

  /**
   * {@inheritDoc ProjectCommand.configureCommand}
   */
  protected configureCommand(command: Command): void {
    command.option('--json', 'print every bundle as JSON');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    _args: readonly (string | undefined)[],
    options: OutdatedOptions
  ): Promise<void> {
    const bundles = await this.projects.installer(options).outdated();
    if (options.json) {
      this.output.json(JsonReport.document({ bundles }));
      return;
    }
    const rows = bundles.filter(
      (bundle) => bundle.updateAvailable || bundle.latest !== bundle.wanted
    );
    if (rows.length === 0) {
      this.output.info(
        `Every bundle is up to date (${bundles.length} bundle(s)).`
      );
      return;
    }
    for (const bundle of rows) {
      this.output.info(this.describe(bundle));
    }
  }

  private describe(bundle: OutdatedBundle): string {
    const current = bundle.current ?? 'not locked';
    const update = bundle.updateAvailable
      ? `${current} -> ${bundle.wanted}`
      : `${current} (wanted)`;
    const latest =
      bundle.latest !== undefined && bundle.latest !== bundle.wanted
        ? `, latest ${bundle.latest} outside ${bundle.requirement}`
        : '';
    return `${bundle.name}: ${update}${latest}`;
  }
}
