import { Command } from 'commander';
import { ProjectOptions } from '../project-services.js';
import { ProjectCommand } from './project-command.js';

/**
 * `okfpm remove <name>`: removes a bundle from the project.
 */
export class RemoveCommand extends ProjectCommand<ProjectOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'remove';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description = 'Remove a bundle from the project';

  /**
   * {@inheritDoc ProjectCommand.configureCommand}
   */
  protected configureCommand(command: Command): void {
    command.argument('<name>', 'local name of the bundle');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    args: readonly (string | undefined)[],
    options: ProjectOptions
  ): Promise<void> {
    this.projects.report(
      await this.projects.installer(options).remove(args[0]!)
    );
  }
}
