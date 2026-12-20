import { CliResult, OkfpmCli } from '../../src/okfpm-cli.js';

/**
 * An {@link OkfpmCli} that records the commands it receives and answers with canned results.
 */
export class FakeOkfpmCli implements OkfpmCli {
  /**
   * The commands received, as `<cwd>: <args>`.
   */
  public readonly calls: string[] = [];

  private readonly results = new Map<string, CliResult>();

  /**
   * @param available whether the CLI is reported as available
   */
  public constructor(public readonly available: boolean = true) {}

  /**
   * Sets the result of a command.
   *
   * @param command the first argument, such as `verify`
   * @param result the result to return
   */
  public answer(command: string, result: CliResult): this {
    this.results.set(command, result);
    return this;
  }

  /**
   * {@inheritDoc OkfpmCli.run}
   */
  public run(args: readonly string[], cwd: string): Promise<CliResult> {
    this.calls.push(`${cwd}: ${args.join(' ')}`);
    return Promise.resolve(
      this.results.get(args[0]) ?? { exitCode: 0, document: {} }
    );
  }
}
