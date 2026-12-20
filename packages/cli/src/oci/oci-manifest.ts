import { Digest } from './digest.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * A content descriptor of the OCI image specification.
 */
export interface OciDescriptor {
  /**
   * Media type of the referenced content.
   */
  readonly mediaType: string;

  /**
   * Digest of the referenced content.
   */
  readonly digest: string;

  /**
   * Size of the referenced content in bytes.
   */
  readonly size: number;

  /**
   * Content embedded in the descriptor, base64 encoded.
   */
  readonly data?: string;

  /**
   * Annotations of the referenced content.
   */
  readonly annotations?: Record<string, string>;
}

/**
 * The JSON form of an OCI image manifest.
 */
export interface OciManifestDocument {
  /**
   * Always `2`.
   */
  readonly schemaVersion: 2;

  /**
   * Media type of the manifest.
   */
  readonly mediaType: string;

  /**
   * Type of the artifact the manifest describes.
   */
  readonly artifactType?: string;

  /**
   * The configuration blob.
   */
  readonly config: OciDescriptor;

  /**
   * The content layers.
   */
  readonly layers: readonly OciDescriptor[];

  /**
   * Annotations of the artifact.
   */
  readonly annotations?: Record<string, string>;
}

/**
 * Media types and annotation keys used by okfpm artifacts.
 */
export class OciMediaTypes {
  /**
   * Media type of an OCI image manifest.
   */
  public static readonly MANIFEST =
    'application/vnd.oci.image.manifest.v1+json';

  /**
   * Artifact type of an okfpm bundle.
   */
  public static readonly BUNDLE_ARTIFACT = 'application/vnd.okfpm.bundle.v1';

  /**
   * Media type of the bundle layer.
   */
  public static readonly BUNDLE_LAYER =
    'application/vnd.okfpm.bundle.layer.v1.tar+gzip';

  /**
   * Media type of the empty configuration recommended for artifacts.
   */
  public static readonly EMPTY_CONFIG = 'application/vnd.oci.empty.v1+json';

  /**
   * Content of the empty configuration.
   */
  public static readonly EMPTY_CONFIG_CONTENT = Buffer.from('{}');
}

/**
 * An OCI image manifest together with its serialized bytes and digest.
 */
export class OciManifest {
  /**
   * Parses and checks a manifest received from a registry.
   *
   * @param content the raw manifest bytes
   */
  public static parse(content: Buffer): OciManifest {
    let document: OciManifestDocument;
    try {
      document = JSON.parse(content.toString('utf8')) as OciManifestDocument;
    } catch {
      throw new OkfpmError(
        'The registry returned a manifest that is not valid JSON.'
      );
    }
    if (
      document.schemaVersion !== 2 ||
      !document.config ||
      !Array.isArray(document.layers)
    ) {
      throw new OkfpmError(
        'The registry returned a manifest that is not an OCI image manifest.'
      );
    }
    return new OciManifest(document, content);
  }

  /**
   * Creates a manifest and serializes it.
   *
   * @param document the manifest document
   */
  public static create(document: OciManifestDocument): OciManifest {
    return new OciManifest(document, Buffer.from(JSON.stringify(document)));
  }

  /**
   * Digest of the serialized manifest.
   */
  public readonly digest: Digest;

  private constructor(
    public readonly document: OciManifestDocument,
    public readonly content: Buffer
  ) {
    this.digest = Digest.of(content);
  }

  /**
   * Artifact type, read from `artifactType` or, for older registries, from the configuration media type.
   */
  public get artifactType(): string {
    return this.document.artifactType ?? this.document.config.mediaType;
  }

  /**
   * Annotations of the artifact.
   */
  public get annotations(): Record<string, string> {
    return this.document.annotations ?? {};
  }

  /**
   * Whether the manifest describes an okfpm bundle.
   */
  public get isBundle(): boolean {
    return this.artifactType === OciMediaTypes.BUNDLE_ARTIFACT;
  }

  /**
   * The single bundle layer of the manifest.
   */
  public get bundleLayer(): OciDescriptor {
    const layers = this.document.layers.filter(
      (layer) => layer.mediaType === OciMediaTypes.BUNDLE_LAYER
    );
    if (layers.length !== 1) {
      throw new OkfpmError(
        `The artifact must have exactly one ${OciMediaTypes.BUNDLE_LAYER} layer.`
      );
    }
    return layers[0];
  }
}
