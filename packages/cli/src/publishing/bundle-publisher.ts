import { BundleAnnotations } from './bundle-annotations.js';
import { PackedBundle } from '../bundle/bundle-archive.js';
import { BundleMetadata } from '../bundle/bundle-metadata.js';
import { Digest } from '../oci/digest.js';
import { OciManifest, OciMediaTypes } from '../oci/oci-manifest.js';
import { OciReference } from '../oci/oci-reference.js';
import { RegistryClient } from '../oci/registry-client.js';

/**
 * The result of publishing a bundle.
 */
export interface PublishResult {
  /**
   * The reference the bundle was published under, pinned to its manifest digest.
   */
  readonly reference: OciReference;

  /**
   * The published manifest.
   */
  readonly manifest: OciManifest;
}

/**
 * Publishes packed bundles to OCI registries as okfpm artifacts.
 */
export class BundlePublisher {
  /**
   * @param registry the registry client
   * @param annotations builds the artifact annotations
   */
  public constructor(
    private readonly registry: RegistryClient,
    private readonly annotations: BundleAnnotations = new BundleAnnotations()
  ) {}

  /**
   * Builds the manifest of a packed bundle.
   *
   * @param packed the packed bundle
   * @param tag the tag the bundle is pushed with
   */
  public manifestFor(packed: PackedBundle, tag?: string): OciManifest {
    return OciManifest.create({
      schemaVersion: 2,
      mediaType: OciMediaTypes.MANIFEST,
      artifactType: OciMediaTypes.BUNDLE_ARTIFACT,
      config: {
        mediaType: OciMediaTypes.EMPTY_CONFIG,
        digest: Digest.of(OciMediaTypes.EMPTY_CONFIG_CONTENT).toString(),
        size: OciMediaTypes.EMPTY_CONFIG_CONTENT.length,
        data: OciMediaTypes.EMPTY_CONFIG_CONTENT.toString('base64'),
      },
      layers: [
        {
          mediaType: OciMediaTypes.BUNDLE_LAYER,
          digest: packed.digest.toString(),
          size: packed.size,
          annotations: {
            [BundleAnnotations.LAYER_TITLE]: BundleAnnotations.LAYER_FILE_NAME,
          },
        },
      ],
      annotations: this.annotations.build(
        BundleMetadata.of(packed.bundle),
        tag
      ),
    });
  }

  /**
   * Uploads a packed bundle and tags it.
   *
   * @param packed the packed bundle
   * @param reference the repository and tag to publish under
   */
  public async publish(
    packed: PackedBundle,
    reference: OciReference
  ): Promise<PublishResult> {
    const manifest = this.manifestFor(packed, reference.tag);
    await this.registry.pushBlob(reference, OciMediaTypes.EMPTY_CONFIG_CONTENT);
    await this.registry.pushBlob(reference, packed.archive);
    await this.registry.pushManifest(reference, manifest);
    return { reference: reference.withDigest(manifest.digest), manifest };
  }
}
