/**
 * Where commands write what they report to the user.
 */
export interface Output {
  /**
   * Writes a result line to standard output.
   *
   * @param message the line to write
   */
  info(message: string): void;

  /**
   * Writes a warning line to standard error.
   *
   * @param message the line to write
   */
  warn(message: string): void;

  /**
   * Writes an error line to standard error.
   *
   * @param message the line to write
   */
  error(message: string): void;

  /**
   * Writes a value as formatted JSON to standard output.
   *
   * @param value the value to write
   */
  json(value: unknown): void;
}

/**
 * Writes to the process standard output and standard error.
 */
export class ConsoleOutput implements Output {
  /**
   * @param stdout the stream for results
   * @param stderr the stream for warnings and errors
   */
  public constructor(
    private readonly stdout: NodeJS.WritableStream = process.stdout,
    private readonly stderr: NodeJS.WritableStream = process.stderr
  ) {}

  /**
   * {@inheritDoc Output.info}
   */
  public info(message: string): void {
    this.stdout.write(`${message}\n`);
  }

  /**
   * {@inheritDoc Output.warn}
   */
  public warn(message: string): void {
    this.stderr.write(`warning: ${message}\n`);
  }

  /**
   * {@inheritDoc Output.error}
   */
  public error(message: string): void {
    this.stderr.write(`error: ${message}\n`);
  }

  /**
   * {@inheritDoc Output.json}
   */
  public json(value: unknown): void {
    this.stdout.write(`${JSON.stringify(value, undefined, 2)}\n`);
  }
}
