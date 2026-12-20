import { Command } from 'commander';
import { OkfLayout } from '../../project/okf-layout.js';
import { JsonReport } from '../json-report.js';
import { ProjectOptions } from '../project-services.js';
import { ProjectCommand } from './project-command.js';

/**
 * Options of the {@link ListCommand}.
 */
export interface ListOptions extends ProjectOptions {
  /**
   * Print every bundle as JSON.
   */
  readonly json?: boolean;
}

/**
 * `okfpm list`: lists the bundles the project installs, with the version the lock pins and whether
 * they are intact, and the bundles it writes itself, without reaching the registry.
 */
export class ListCommand extends ProjectCommand<ListOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'list';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description =
    'List the bundles of the project and the versions installed';

  /**
   * {@inheritDoc ProjectCommand.configureCommand}
   */
  protected configureCommand(command: Command): void {
    command.alias('ls').option('--json', 'print every bundle as JSON');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    _args: readonly (string | undefined)[],
    options: ListOptions
  ): Promise<void> {
    const installer = this.projects.installer(options);
    const bundles = await installer.list();
    const authored = await installer.authored();
    if (options.json) {
      this.output.json(JsonReport.document({ bundles, authored }));
      return;
    }
    if (bundles.length === 0 && authored.length === 0) {
      this.output.info(`No bundles in ${OkfLayout.MANIFEST}.`);
      return;
    }
    for (const bundle of bundles) {
      const version = bundle.tag ?? bundle.requirement;
      const state = bundle.state === 'intact' ? '' : ` (${bundle.state})`;
      this.output.info(
        `${bundle.name}@${version}${state}${bundle.title ? ` - ${bundle.title}` : ''}`
      );
    }
    for (const bundle of authored) {
      this.output.info(
        `${bundle.directory}/ (written here)${bundle.title ? ` - ${bundle.title}` : ''}`
      );
    }
  }
}
