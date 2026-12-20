import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The outcome of an `okfpm` command run with `--json`.
 */
export interface CliResult {
  /**
   * The exit code, `0` on success.
   */
  readonly exitCode: number;

  /**
   * The JSON document printed on stdout, when the command printed one.
   */
  readonly document?: Record<string, unknown>;

  /**
   * The message of the last `error:` line on stderr, when the command failed.
   */
  readonly error?: string;
}

/**
 * Runs the public `okfpm` command line interface.
 */
export interface OkfpmCli {
  /**
   * Whether an `okfpm` executable was found.
   */
  readonly available: boolean;

  /**
   * Runs `okfpm` with arguments in a directory.
   *
   * @param args the command line arguments
   * @param cwd the working directory
   */
  run(args: readonly string[], cwd: string): Promise<CliResult>;
}

/**
 * Runs the `okfpm` executable the plugin installs, `node_modules/okfpm` inside the plugin
 * directory, with the current Node.js; without one, it runs an `okfpm` found on the `PATH`.
 */
export class ProcessOkfpmCli implements OkfpmCli {
  /**
   * Path of the CLI entry point inside the okfpm npm package.
   */
  public static readonly PACKAGE_ENTRY_POINT = join(
    'node_modules',
    'okfpm',
    'assets',
    'bin',
    'okfpm.mjs'
  );

  /**
   * Creates the CLI runner for an environment.
   *
   * @param environment the environment, whose `CLAUDE_PLUGIN_ROOT` points to the plugin directory
   */
  public static fromEnvironment(
    environment: NodeJS.ProcessEnv = process.env
  ): ProcessOkfpmCli {
    const pluginRoot = environment.CLAUDE_PLUGIN_ROOT;
    const entryPoint = pluginRoot
      ? join(pluginRoot, ProcessOkfpmCli.PACKAGE_ENTRY_POINT)
      : undefined;
    return entryPoint && existsSync(entryPoint)
      ? new ProcessOkfpmCli(process.execPath, [entryPoint], environment)
      : new ProcessOkfpmCli('okfpm', [], environment);
  }

  private static parse(stdout: string): Record<string, unknown> | undefined {
    try {
      const value: unknown = JSON.parse(stdout);
      return typeof value === 'object' && value !== null
        ? (value as Record<string, unknown>)
        : undefined;
    } catch {
      return undefined;
    }
  }

  private static lastError(stderr: string): string | undefined {
    const lines = stderr
      .split('\n')
      .filter((line) => line.startsWith('error: '))
      .map((line) => line.slice('error: '.length));
    return lines.at(-1);
  }

  /**
   * @param executable the program to run
   * @param prefix the arguments that come before the okfpm arguments
   * @param environment the environment of the child process
   */
  public constructor(
    private readonly executable: string,
    private readonly prefix: readonly string[],
    private readonly environment: NodeJS.ProcessEnv
  ) {}

  /**
   * {@inheritDoc OkfpmCli.available}
   */
  public get available(): boolean {
    return this.prefix.length > 0 || this.onPath();
  }

  /**
   * {@inheritDoc OkfpmCli.run}
   */
  public run(args: readonly string[], cwd: string): Promise<CliResult> {
    return new Promise((resolve) => {
      execFile(
        this.executable,
        [...this.prefix, ...args],
        { cwd, env: this.environment, maxBuffer: 16 * 1024 * 1024 },
        (error, stdout, stderr) => {
          const code = (error as { code?: unknown } | null)?.code;
          resolve({
            exitCode: error ? (typeof code === 'number' ? code : 127) : 0,
            document: ProcessOkfpmCli.parse(stdout),
            error: error
              ? (ProcessOkfpmCli.lastError(stderr) ?? error.message)
              : undefined,
          });
        }
      );
    });
  }

  private onPath(): boolean {
    const separator = process.platform === 'win32' ? ';' : ':';
    const names =
      process.platform === 'win32'
        ? [`${this.executable}.cmd`, `${this.executable}.exe`]
        : [this.executable];
    return (this.environment.PATH ?? '')
      .split(separator)
      .some((directory) =>
        names.some((name) => existsSync(join(directory, name)))
      );
  }
}
