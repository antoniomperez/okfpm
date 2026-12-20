import { Bundle } from './bundle.js';
import { FrontmatterParser } from './frontmatter.js';

/**
 * Bundle-level metadata read from the frontmatter of the root `index.md`.
 */
export class BundleMetadata {
  /**
   * Extension key that names the default OCI repository of the bundle.
   */
  public static readonly REPOSITORY_KEY = 'x-okfpm-repository';

  /**
   * Reads the metadata of a bundle.
   *
   * @param bundle the bundle
   * @param parser the frontmatter parser
   */
  public static of(
    bundle: Bundle,
    parser: FrontmatterParser = new FrontmatterParser()
  ): BundleMetadata {
    const index = bundle.text(Bundle.INDEX_FILE);
    const result = index === undefined ? undefined : parser.parse(index);
    const data = result?.kind === 'present' ? result.data : {};
    return new BundleMetadata(
      BundleMetadata.stringOrUndefined(data.okf_version),
      BundleMetadata.stringOrUndefined(data.title),
      BundleMetadata.stringOrUndefined(data.description),
      BundleMetadata.stringOrUndefined(data.license),
      BundleMetadata.stringOrUndefined(data[BundleMetadata.REPOSITORY_KEY])
    );
  }

  private static stringOrUndefined(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() !== '' ? value : undefined;
  }

  /**
   * @param okfVersion the OKF specification version the bundle follows
   * @param title the bundle title
   * @param description the bundle description
   * @param license the SPDX expression or license file path of the bundle
   * @param repository the default OCI repository of the bundle
   */
  public constructor(
    public readonly okfVersion?: string,
    public readonly title?: string,
    public readonly description?: string,
    public readonly license?: string,
    public readonly repository?: string
  ) {}
}
