import { BundleArchive } from '../bundle/bundle-archive.js';
import { Bundle } from '../bundle/bundle.js';
import { OkfpmError } from '../errors/okfpm-error.js';
import { Digest } from '../oci/digest.js';
import { OciManifest } from '../oci/oci-manifest.js';
import { OciReference } from '../oci/oci-reference.js';
import { RegistryClient } from '../oci/registry-client.js';

/**
 * A bundle downloaded from a registry.
 */
export interface FetchedBundle {
  /**
   * The reference the bundle was fetched from, pinned to its manifest digest.
   */
  readonly reference: OciReference;

  /**
   * The manifest of the artifact.
   */
  readonly manifest: OciManifest;

  /**
   * The files of the bundle.
   */
  readonly bundle: Bundle;
}

/**
 * Downloads okfpm bundle artifacts from OCI registries.
 */
export class BundleFetcher {
  /**
   * @param registry the registry client
   * @param archive unpacks the bundle layer
   */
  public constructor(
    private readonly registry: RegistryClient,
    private readonly archive: BundleArchive = new BundleArchive()
  ) {}

  /**
   * Downloads the manifest of a bundle artifact and checks its type.
   *
   * @param reference the artifact reference
   */
  public async inspect(reference: OciReference): Promise<OciManifest> {
    const manifest = await this.registry.pullManifest(reference);
    if (!manifest.isBundle) {
      throw new OkfpmError(
        `${reference.toString()} is not an okfpm bundle (artifact type "${manifest.artifactType}").`
      );
    }
    return manifest;
  }

  /**
   * Downloads and unpacks a bundle.
   *
   * @param reference the artifact reference
   */
  public async fetch(reference: OciReference): Promise<FetchedBundle> {
    const manifest = await this.inspect(reference);
    const layer = manifest.bundleLayer;
    const archive = await this.registry.pullBlob(
      reference,
      Digest.parse(layer.digest)
    );
    return {
      reference: reference.withDigest(manifest.digest),
      manifest,
      bundle: this.archive.unpack(archive),
    };
  }
}
