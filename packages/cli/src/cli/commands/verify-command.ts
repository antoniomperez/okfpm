import { Command } from 'commander';
import { OkfpmError } from '../../errors/okfpm-error.js';
import { OkfLayout } from '../../project/okf-layout.js';
import { ProjectOptions } from '../project-services.js';
import { ProjectCommand } from './project-command.js';
import { JsonReport } from '../json-report.js';

/**
 * Options of the {@link VerifyCommand}.
 */
export interface VerifyOptions extends ProjectOptions {
  /**
   * Print the problems as JSON.
   */
  readonly json?: boolean;
}

/**
 * `okfpm verify`: fails when an installed bundle is missing or was modified.
 */
export class VerifyCommand extends ProjectCommand<VerifyOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'verify';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description =
    'Check that the installed bundles are present and unmodified';

  /**
   * {@inheritDoc ProjectCommand.configureCommand}
   */
  protected configureCommand(command: Command): void {
    command.option('--json', 'print the problems as JSON');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    _args: readonly (string | undefined)[],
    options: VerifyOptions
  ): Promise<void> {
    const problems = await this.projects.installer(options).verify();
    if (options.json) {
      this.output.json(
        JsonReport.document({ valid: problems.length === 0, problems })
      );
    } else if (problems.length === 0) {
      this.output.info('Every installed bundle is intact.');
    } else {
      for (const problem of problems) {
        this.output.error(
          `${OkfLayout.DIRECTORY}/${problem.name} ${problem.message}`
        );
        for (const [kind, paths] of Object.entries(problem.changes ?? {})) {
          for (const path of paths as string[]) {
            this.output.error(`  ${kind}: ${path}`);
          }
        }
      }
    }
    if (problems.length > 0) {
      throw new OkfpmError(`${problems.length} bundle(s) failed verification.`);
    }
  }
}
