import { Command } from 'commander';
import { BundleReader } from '../../bundle/bundle-reader.js';
import { BundleValidator } from '../../bundle/bundle-validator.js';
import { ConceptTrust } from '../../bundle/validation-report.js';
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
   * Fail when a concept is not human-reviewed.
   */
  readonly requireReviewed?: boolean;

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
      .option(
        '--require-reviewed',
        'fail when a concept has no current verification by a human: actor'
      )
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
      await this.reader.read(args[0] ?? '.'),
      { requireReviewed: options.requireReviewed }
    );
    const failures = report.failures(options.strict ?? false);
    if (options.json) {
      this.output.json(
        JsonReport.document({
          valid: report.isValid,
          concepts: report.conceptCount,
          issues: report.issues,
          trust: report.trust,
        })
      );
    } else if (report.isValid) {
      this.output.info(
        `The bundle is valid: ${report.conceptCount} concept(s).`
      );
    } else {
      for (const issue of report.issues) {
        const [line] = report.format([issue]);
        if (failures.includes(issue)) {
          this.output.error(line);
        } else {
          this.output.warn(line);
        }
      }
    }
    if (!options.json && !options.requireReviewed) {
      this.reportUnreviewed(report.unreviewed);
    }
    if (failures.length > 0) {
      throw new OkfpmError(
        `The bundle has ${failures.length} validation problem(s).`
      );
    }
  }

  private reportUnreviewed(unreviewed: readonly ConceptTrust[]): void {
    if (unreviewed.length === 0) {
      return;
    }
    this.output.info(
      `${unreviewed.length} concept(s) have no current verification by a "human:" actor, so --require-reviewed refuses the bundle:`
    );
    for (const concept of unreviewed) {
      this.output.info(`  ${concept.path}: ${concept.tier}`);
    }
  }
}
