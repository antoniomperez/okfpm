import { Command } from 'commander';
import { OkfLayout } from '../../project/okf-layout.js';
import { ProjectOptions } from '../project-services.js';
import { ProjectCommand } from './project-command.js';
import { JsonReport } from '../json-report.js';

/**
 * Options of the {@link InstallCommand}.
 */
export interface InstallCommandOptions extends ProjectOptions {
  /**
   * Install exactly what the lock file pins.
   */
  readonly frozenLockfile?: boolean;

  /**
   * Discard local changes to installed bundles.
   */
  readonly force?: boolean;

  /**
   * Print what changed as JSON.
   */
  readonly json?: boolean;
}

/**
 * `okfpm install`: installs the bundles of the project.
 */
export class InstallCommand extends ProjectCommand<InstallCommandOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'install';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description = `Install the bundles of ${OkfLayout.MANIFEST}`;

  /**
   * {@inheritDoc ProjectCommand.configureCommand}
   */
  protected configureCommand(command: Command): void {
    command
      .option(
        '--frozen-lockfile',
        `install exactly what ${OkfLayout.LOCK} pins and fail if it is out of date`
      )
      .option('-f, --force', 'discard local changes to installed bundles')
      .option('--json', 'print what changed as JSON');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    _args: readonly (string | undefined)[],
    options: InstallCommandOptions
  ): Promise<void> {
    const report = await this.projects.installer(options).install(options);
    if (options.json) {
      this.output.json(JsonReport.document({ ...report }));
    } else {
      this.projects.report(report);
    }
  }
}
