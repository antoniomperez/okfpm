import { Command } from 'commander';
import { Output } from './output.js';

/**
 * A command of the okfpm command line interface.
 *
 * Subclasses declare their arguments and options in {@link OkfpmCommand.configure} and do their
 * work in {@link OkfpmCommand.execute}. Commander is only used to parse the command line.
 *
 * @typeParam TOptions the shape of the parsed options
 */
export abstract class OkfpmCommand<
  TOptions extends object = Record<string, never>,
> {
  /**
   * Name of the command, as typed after `okfpm`.
   */
  public abstract readonly name: string;

  /**
   * One-line description shown in the help.
   */
  public abstract readonly description: string;

  /**
   * @param output where the command reports to the user
   */
  protected constructor(protected readonly output: Output) {}

  /**
   * Adds the command to a Commander program.
   *
   * @param program the program to add the command to
   * @returns the Commander command created
   */
  public register(program: Command): Command {
    const command = program.command(this.name).description(this.description);
    this.configure(command);
    command.action(async (...parameters: unknown[]) => {
      const parsed = parameters[parameters.length - 1] as Command;
      await this.execute(
        (parsed.processedArgs as (string | string[] | undefined)[]).flat(),
        parsed.opts<TOptions>()
      );
    });
    return command;
  }

  /**
   * Declares the arguments and options of the command.
   *
   * @param command the Commander command to configure
   */
  protected abstract configure(command: Command): void;

  /**
   * Runs the command.
   *
   * @param args the parsed positional arguments, in declaration order; the values of a final variadic argument are spread at its position
   * @param options the parsed options
   */
  protected abstract execute(
    args: readonly (string | undefined)[],
    options: TOptions
  ): Promise<void>;
}
