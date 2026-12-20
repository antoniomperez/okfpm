import { Command } from 'commander';
import { ProjectOptions } from '../project-services.js';
import { ProjectCommand } from './project-command.js';

/**
 * Options of the {@link UpdateCommand}.
 */
export interface UpdateOptions extends ProjectOptions {
  /**
   * Discard local changes to installed bundles.
   */
  readonly force?: boolean;
}

/**
 * `okfpm update [names...]`: installs the newest versions the requirements allow.
 */
export class UpdateCommand extends ProjectCommand<UpdateOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'update';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description =
    'Install the newest versions the requirements allow';

  /**
   * {@inheritDoc ProjectCommand.configureCommand}
   */
  protected configureCommand(command: Command): void {
    command
      .argument('[names...]', 'bundles to update (default: all)')
      .option('-f, --force', 'discard local changes to installed bundles');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    args: readonly (string | undefined)[],
    options: UpdateOptions
  ): Promise<void> {
    const names = args.filter((name): name is string => name !== undefined);
    this.projects.report(
      await this.projects.installer(options).update(names, options)
    );
  }
}
