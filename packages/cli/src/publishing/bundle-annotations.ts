import { BundleMetadata } from '../bundle/bundle-metadata.js';

/**
 * Builds the OCI annotations of a bundle artifact from its metadata.
 */
export class BundleAnnotations {
  /**
   * Annotation that holds the OKF specification version of the bundle.
   */
  public static readonly OKF_VERSION = 'dev.okfpm.okf.version';

  /**
   * Annotation that holds the bundle title.
   */
  public static readonly TITLE = 'org.opencontainers.image.title';

  /**
   * Annotation that holds the bundle description.
   */
  public static readonly DESCRIPTION = 'org.opencontainers.image.description';

  /**
   * Annotation that holds the bundle license.
   */
  public static readonly LICENSES = 'org.opencontainers.image.licenses';

  /**
   * Annotation that holds the version, which is the tag the bundle was pushed with.
   */
  public static readonly VERSION = 'org.opencontainers.image.version';

  /**
   * Annotation that holds the file name of a layer.
   */
  public static readonly LAYER_TITLE = 'org.opencontainers.image.title';

  /**
   * File name given to the bundle layer.
   */
  public static readonly LAYER_FILE_NAME = 'bundle.tar.gz';

  /**
   * Builds the manifest annotations of a bundle.
   *
   * @param metadata the bundle metadata
   * @param tag the tag the bundle is pushed with
   */
  public build(metadata: BundleMetadata, tag?: string): Record<string, string> {
    const annotations: Record<string, string> = {};
    this.set(annotations, BundleAnnotations.TITLE, metadata.title);
    this.set(annotations, BundleAnnotations.DESCRIPTION, metadata.description);
    this.set(annotations, BundleAnnotations.LICENSES, metadata.license);
    this.set(annotations, BundleAnnotations.OKF_VERSION, metadata.okfVersion);
    this.set(annotations, BundleAnnotations.VERSION, tag);
    return annotations;
  }

  private set(
    annotations: Record<string, string>,
    key: string,
    value: string | undefined
  ): void {
    if (value !== undefined) {
      annotations[key] = value;
    }
  }
}
