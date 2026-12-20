import { Command } from 'commander';
import { ProjectOptions } from '../project-services.js';
import { ProjectCommand } from './project-command.js';

/**
 * Options of the {@link AddCommand}.
 */
export interface AddOptions extends ProjectOptions {
  /**
   * Local name of the bundle.
   */
  readonly name?: string;
}

/**
 * `okfpm add <reference>`: adds a bundle to the project and installs it.
 */
export class AddCommand extends ProjectCommand<AddOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'add';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description = 'Add a bundle to the project and install it';

  /**
   * {@inheritDoc ProjectCommand.configureCommand}
   */
  protected configureCommand(command: Command): void {
    command
      .argument(
        '<reference>',
        'bundle and version, such as ghcr.io/acme/runbooks:^1.2'
      )
      .option(
        '-n, --name <name>',
        'local name of the bundle (default: the last segment of the repository)'
      );
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    args: readonly (string | undefined)[],
    options: AddOptions
  ): Promise<void> {
    this.projects.report(
      await this.projects.installer(options).add(args[0]!, options.name)
    );
  }
}
