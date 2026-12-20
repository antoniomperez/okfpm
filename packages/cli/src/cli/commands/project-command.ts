import { Command } from 'commander';
import { OkfpmCommand } from '../okfpm-command.js';
import { Output } from '../output.js';
import { ProjectOptions, ProjectServices } from '../project-services.js';

/**
 * Base of the commands that work on a consumer project, which share the `--cwd` and `--plain-http` options.
 *
 * @typeParam TOptions the shape of the parsed options
 */
export abstract class ProjectCommand<
  TOptions extends ProjectOptions,
> extends OkfpmCommand<TOptions> {
  /**
   * @param output where the command reports to the user
   * @param projects creates the project installer
   */
  public constructor(
    output: Output,
    protected readonly projects: ProjectServices
  ) {
    super(output);
  }

  /**
   * {@inheritDoc OkfpmCommand.configure}
   */
  protected configure(command: Command): void {
    this.configureCommand(command);
    command
      .option('-C, --cwd <directory>', 'root directory of the project', '.')
      .option('--plain-http', 'use plain HTTP instead of HTTPS');
  }

  /**
   * Declares the arguments and options specific to the command.
   *
   * @param command the Commander command to configure
   */
  protected abstract configureCommand(command: Command): void;
}
