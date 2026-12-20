/**
 * An expected failure that is reported to the user without a stack trace.
 */
export class OkfpmError extends Error {
  /**
   * @param message the message shown to the user
   * @param exitCode the process exit code to use when the error ends the command
   */
  public constructor(
    message: string,
    public readonly exitCode: number = 1
  ) {
    super(message);
    this.name = 'OkfpmError';
  }
}
