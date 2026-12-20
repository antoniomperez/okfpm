import { HookHandler } from './handlers/hook-handler.js';
import { PreToolUseHandler } from './handlers/pre-tool-use-handler.js';
import { SessionStartHandler } from './handlers/session-start-handler.js';
import { StopHandler } from './handlers/stop-handler.js';
import { HookInput } from './hook-event.js';
import { OkfpmCli, ProcessOkfpmCli } from './okfpm-cli.js';

/**
 * Where the application writes its output.
 */
export interface HookStreams {
  /**
   * Receives the JSON output of the hook.
   */
  readonly stdout: { write(text: string): unknown };

  /**
   * Receives error messages, which Claude Code shows as non-blocking hook errors.
   */
  readonly stderr: { write(text: string): unknown };
}

/**
 * The composition root of the hooks bundle: `okfpm-hooks.mjs <event>` reads the event JSON from
 * stdin, runs its handler and writes the handler's decision to stdout.
 *
 * It exits with `0` whether or not the handler reports a decision, and with `1`, a
 * non-blocking error, when the event is unknown or a handler fails.
 */
export class HookApplication {
  /**
   * Builds the application with the handlers of every supported event.
   *
   * @param cli runs the okfpm command line interface
   * @param environment the environment of the hook process
   */
  public static create(
    cli: OkfpmCli = ProcessOkfpmCli.fromEnvironment(),
    environment: NodeJS.ProcessEnv = process.env
  ): HookApplication {
    return new HookApplication([
      new PreToolUseHandler(),
      new SessionStartHandler(cli, environment),
      new StopHandler(cli, environment),
    ]);
  }

  private static parse(stdin: string): HookInput {
    const value: unknown = stdin.trim() === '' ? {} : JSON.parse(stdin);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error('the hook input is not a JSON object');
    }
    return value as HookInput;
  }

  /**
   * @param handlers the handlers, by event name
   */
  public constructor(private readonly handlers: readonly HookHandler[]) {}

  /**
   * Runs the handler of an event.
   *
   * @param event the event name, such as `pre-tool-use`
   * @param stdin the JSON input Claude Code sent
   * @param streams where to write the output
   * @returns the exit code
   */
  public async run(
    event: string | undefined,
    stdin: string,
    streams: HookStreams
  ): Promise<number> {
    const handler = this.handlers.find((candidate) => candidate.name === event);
    if (!handler) {
      streams.stderr.write(
        `okfpm hooks: unknown event "${event ?? ''}"; expected one of ${this.handlers.map((candidate) => candidate.name).join(', ')}.\n`
      );
      return 1;
    }
    try {
      const output = await handler.handle(HookApplication.parse(stdin));
      if (output) {
        streams.stdout.write(`${JSON.stringify(output)}\n`);
      }
      return 0;
    } catch (error) {
      streams.stderr.write(
        `okfpm hooks: ${error instanceof Error ? error.message : String(error)}\n`
      );
      return 1;
    }
  }
}
