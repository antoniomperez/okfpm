import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/**
 * Where the `--help` output of a command line program comes from.
 */
export interface HelpSource {
  /**
   * Returns the help of the program, or of one of its commands.
   *
   * @param command the command, or none for the program itself
   */
  help(command?: string): Promise<string>;
}

/**
 * Reads the help of a Node.js executable by running it with `--help`.
 */
export class ExecutableHelpSource implements HelpSource {
  private readonly run = promisify(execFile);

  /**
   * @param executable path of the JavaScript executable to run with Node.js
   */
  public constructor(private readonly executable: string) {}

  /**
   * {@inheritDoc HelpSource.help}
   */
  public async help(command?: string): Promise<string> {
    const args = command === undefined ? ['--help'] : [command, '--help'];
    const { stdout } = await this.run(
      process.execPath,
      [this.executable, ...args],
      { env: { ...process.env, NO_COLOR: '1' } }
    );
    return stdout;
  }
}
