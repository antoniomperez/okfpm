import { Output } from './output.js';
import { BundleArchive, PackedBundle } from '../bundle/bundle-archive.js';
import { BundleReader } from '../bundle/bundle-reader.js';
import { BundleValidator } from '../bundle/bundle-validator.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * Reads, validates and packs a bundle directory for the commands that publish bundles.
 *
 * Validation problems are reported as warnings, or end the command in strict mode.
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
   * @param strict fail when the bundle has validation problems
   */
  public async pack(directory: string, strict: boolean): Promise<PackedBundle> {
    const bundle = await this.reader.read(directory);
    const report = this.validator.validate(bundle);
    if (!report.isValid) {
      const lines = report.format();
      if (strict) {
        for (const line of lines) {
          this.output.error(line);
        }
        throw new OkfpmError(
          `The bundle has ${lines.length} validation problem(s).`
        );
      }
      for (const line of lines) {
        this.output.warn(line);
      }
    }
    return this.archive.pack(bundle);
  }
}
