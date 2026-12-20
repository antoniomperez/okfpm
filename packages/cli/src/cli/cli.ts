import { Command, CommanderError } from 'commander';
import { OkfpmCommand } from './okfpm-command.js';
import { Output } from './output.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * The okfpm command line program: registers the commands and runs one of them.
 */
export class Cli {
  /**
   * @param commands the commands of the program
   * @param output where errors are reported
   * @param version the version printed by `--version`
   */
  public constructor(
    private readonly commands: readonly OkfpmCommand<object>[],
    private readonly output: Output,
    private readonly version: string
  ) {}

  /**
   * Parses a command line and runs the matching command.
   *
   * @param argv the full command line, including the Node.js executable and script
   * @returns the process exit code
   */
  public async run(argv: readonly string[]): Promise<number> {
    const program = this.program();
    try {
      await program.parseAsync([...argv]);
      return 0;
    } catch (error) {
      return this.handle(error);
    }
  }

  private program(): Command {
    const program = new Command('okfpm')
      .description('Package manager for Open Knowledge Format (OKF) bundles')
      .version(this.version, '-v, --version')
      .showHelpAfterError()
      .exitOverride();
    for (const command of this.commands) {
      command.register(program).exitOverride();
    }
    return program;
  }

  private handle(error: unknown): number {
    if (error instanceof CommanderError) {
      return error.exitCode;
    }
    if (error instanceof OkfpmError) {
      this.output.error(error.message);
      return error.exitCode;
    }
    this.output.error(
      error instanceof Error ? (error.stack ?? error.message) : String(error)
    );
    return 1;
  }
}
