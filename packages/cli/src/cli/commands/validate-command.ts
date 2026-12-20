import { Command } from 'commander';
import { BundleReader } from '../../bundle/bundle-reader.js';
import { BundleValidator } from '../../bundle/bundle-validator.js';
import { OkfpmError } from '../../errors/okfpm-error.js';
import { JsonReport } from '../json-report.js';
import { OkfpmCommand } from '../okfpm-command.js';
import { Output } from '../output.js';

/**
 * Options of the {@link ValidateCommand}.
 */
export interface ValidateOptions {
  /**
   * Exit with an error when the bundle has problems.
   */
  readonly strict?: boolean;

  /**
   * Print the report as JSON.
   */
  readonly json?: boolean;
}

/**
 * `okfpm validate [directory]`: checks a bundle against the OKF structural rules.
 */
export class ValidateCommand extends OkfpmCommand<ValidateOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'validate';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description =
    'Check a bundle against the OKF structural rules';

  /**
   * @param output where the command reports to the user
   * @param reader reads the bundle directory
   * @param validator validates the bundle
   */
  public constructor(
    output: Output,
    private readonly reader: BundleReader,
    private readonly validator: BundleValidator
  ) {
    super(output);
  }

  /**
   * {@inheritDoc OkfpmCommand.configure}
   */
  protected configure(command: Command): void {
    command
      .argument('[directory]', 'bundle root directory', '.')
      .option('--strict', 'exit with an error when the bundle has problems')
      .option('--json', 'print the report as JSON');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    args: readonly (string | undefined)[],
    options: ValidateOptions
  ): Promise<void> {
    const report = this.validator.validate(
      await this.reader.read(args[0] ?? '.')
    );
    if (options.json) {
      this.output.json(
        JsonReport.document({
          valid: report.isValid,
          concepts: report.conceptCount,
          issues: report.issues,
        })
      );
    } else if (report.isValid) {
      this.output.info(
        `The bundle is valid: ${report.conceptCount} concept(s).`
      );
    } else {
      for (const line of report.format()) {
        if (options.strict) {
          this.output.error(line);
        } else {
          this.output.warn(line);
        }
      }
    }
    if (options.strict && !report.isValid) {
      throw new OkfpmError(
        `The bundle has ${report.issues.length} validation problem(s).`
      );
    }
  }
}
