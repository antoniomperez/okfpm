import { HookInput, HookOutput } from '../hook-event.js';

/**
 * Handles one Claude Code hook event.
 *
 * @typeParam TInput the input of the event
 */
export abstract class HookHandler<TInput extends HookInput = HookInput> {
  /**
   * Name of the event on the command line of the hooks bundle, such as `pre-tool-use`.
   */
  public abstract readonly name: string;

  /**
   * Decides what to tell Claude Code about an event.
   *
   * @param input the event input
   * @returns the JSON output of the hook, or nothing when it has no decision to report
   */
  public abstract handle(input: TInput): Promise<HookOutput>;
}
