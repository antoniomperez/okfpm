import { Output } from '../../src/cli/output.js';

/**
 * An {@link Output} that keeps every line in memory.
 */
export class MemoryOutput implements Output {
  /**
   * Result lines.
   */
  public readonly infos: string[] = [];

  /**
   * Warning lines.
   */
  public readonly warnings: string[] = [];

  /**
   * Error lines.
   */
  public readonly errors: string[] = [];

  /**
   * JSON values written.
   */
  public readonly values: unknown[] = [];

  /**
   * {@inheritDoc Output.info}
   */
  public info(message: string): void {
    this.infos.push(message);
  }

  /**
   * {@inheritDoc Output.warn}
   */
  public warn(message: string): void {
    this.warnings.push(message);
  }

  /**
   * {@inheritDoc Output.error}
   */
  public error(message: string): void {
    this.errors.push(message);
  }

  /**
   * {@inheritDoc Output.json}
   */
  public json(value: unknown): void {
    this.values.push(value);
  }
}
