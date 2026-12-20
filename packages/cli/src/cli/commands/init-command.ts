import { Command } from 'commander';
import { OkfLayout } from '../../project/okf-layout.js';
import { ProjectOptions } from '../project-services.js';
import { ProjectCommand } from './project-command.js';

/**
 * Options of the {@link InitCommand}.
 */
export interface InitOptions extends ProjectOptions {
  /**
   * Agent instruction files to maintain.
   */
  readonly agentsFile?: string[];
}

/**
 * `okfpm init`: prepares a project to install OKF bundles.
 */
export class InitCommand extends ProjectCommand<InitOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'init';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description = `Prepare a project to install OKF bundles in ${OkfLayout.DIRECTORY}/`;

  /**
   * {@inheritDoc ProjectCommand.configureCommand}
   */
  protected configureCommand(command: Command): void {
    command.option(
      '--agents-file <file...>',
      'agent instruction files to maintain (default: AGENTS.md and CLAUDE.md, those that exist)'
    );
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    _args: readonly (string | undefined)[],
    options: InitOptions
  ): Promise<void> {
    const manifest = await this.projects
      .installer(options)
      .init(options.agentsFile);
    this.output.info(
      `Initialized ${OkfLayout.DIRECTORY}/ (agent instructions in ${manifest.agentsFiles.join(', ')}).`
    );
  }
}
