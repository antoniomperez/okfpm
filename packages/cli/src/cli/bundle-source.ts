import { Output } from './output.js';
import { BundleArchive, PackedBundle } from '../bundle/bundle-archive.js';
import { BundleReader } from '../bundle/bundle-reader.js';
import { BundleValidator } from '../bundle/bundle-validator.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * How {@link BundleSource.pack} validates a bundle.
 */
export interface BundleSourceOptions {
  /**
   * Fail when the bundle has validation problems.
   */
  readonly strict?: boolean;

  /**
   * Fail when a concept is not human-reviewed.
   */
  readonly requireReviewed?: boolean;

  /**
   * Warn when a concept is not human-reviewed, when that does not fail.
   */
  readonly warnUnreviewed?: boolean;
}

/**
 * Reads, validates and packs a bundle directory for the commands that publish bundles.
 *
 * Validation problems are reported as warnings; those that fail validation, every problem in
 * strict mode, are reported as errors and end the command.
 */
export class BundleSource {
  /**
   * @param reader reads the bundle directory
   * @param validator validates the bundle
   * @param archive packs the bundle
   * @param output reports validation problems
   */
  public constructor(
    private readonly reader: BundleReader,
    private readonly validator: BundleValidator,
    private readonly archive: BundleArchive,
    private readonly output: Output
  ) {}

  /**
   * Reads, validates and packs a bundle directory.
   *
   * @param directory the bundle root
   * @param options how to validate the bundle
   */
  public async pack(
    directory: string,
    options: BundleSourceOptions = {}
  ): Promise<PackedBundle> {
    const bundle = await this.reader.read(directory);
    const report = this.validator.validate(bundle, {
      requireReviewed: options.requireReviewed,
    });
    const failures = report.failures(options.strict ?? false);
    for (const line of report.format(
      report.issues.filter((issue) => !failures.includes(issue))
    )) {
      this.output.warn(line);
    }
    if (failures.length > 0) {
      for (const line of report.format(failures)) {
        this.output.error(line);
      }
      throw new OkfpmError(
        `The bundle has ${failures.length} validation problem(s).`
      );
    }
    const unreviewed = report.unreviewed.length;
    if (options.warnUnreviewed && !options.requireReviewed && unreviewed > 0) {
      this.output.warn(
        `${unreviewed} concept(s) have no current verification by a "human:" actor: run "okfpm validate" to list them, or add --require-reviewed to publish only reviewed content.`
      );
    }
    return this.archive.pack(bundle);
  }
}
