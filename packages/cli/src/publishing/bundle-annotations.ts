import { BundleMetadata } from '../bundle/bundle-metadata.js';

/**
 * Builds the OCI annotations of a bundle artifact from its metadata.
 *
 * Every annotation comes from the bundle content, never from where or under which tag it is
 * pushed, so the same bundle always has the same manifest digest and one artifact can carry
 * several tags.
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
   */
  public build(metadata: BundleMetadata): Record<string, string> {
    const annotations: Record<string, string> = {};
    this.set(annotations, BundleAnnotations.TITLE, metadata.title);
    this.set(annotations, BundleAnnotations.DESCRIPTION, metadata.description);
    this.set(annotations, BundleAnnotations.LICENSES, metadata.license);
    this.set(annotations, BundleAnnotations.OKF_VERSION, metadata.okfVersion);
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
