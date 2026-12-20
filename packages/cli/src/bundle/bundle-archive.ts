import { Bundle } from './bundle.js';
import { DeterministicGzip } from '../archive/deterministic-gzip.js';
import { TarReader } from '../archive/tar-reader.js';
import { TarWriter } from '../archive/tar-writer.js';
import { OkfpmError } from '../errors/okfpm-error.js';
import { Digest } from '../oci/digest.js';

/**
 * A bundle packed into a deterministic gzip-compressed tar archive.
 */
export class PackedBundle {
  /**
   * The digest of the archive.
   */
  public readonly digest: Digest;

  /**
   * @param archive the compressed archive
   * @param bundle the bundle the archive holds
   */
  public constructor(
    public readonly archive: Buffer,
    public readonly bundle: Bundle
  ) {
    this.digest = Digest.of(archive);
  }

  /**
   * Size of the archive in bytes.
   */
  public get size(): number {
    return this.archive.length;
  }
}

/**
 * Packs bundles into deterministic `tar+gzip` archives and unpacks them.
 */
export class BundleArchive {
  /**
   * @param tarWriter writes the tar archive
   * @param tarReader reads the tar archive
   * @param gzip compresses and decompresses the archive
   */
  public constructor(
    private readonly tarWriter: TarWriter = new TarWriter(),
    private readonly tarReader: TarReader = new TarReader(),
    private readonly gzip: DeterministicGzip = new DeterministicGzip()
  ) {}

  /**
   * Packs a bundle.
   *
   * @param bundle the bundle to pack
   */
  public pack(bundle: Bundle): PackedBundle {
    if (bundle.size === 0) {
      throw new OkfpmError('The bundle is empty.');
    }
    return new PackedBundle(
      this.gzip.compress(this.tarWriter.write(bundle.entries)),
      bundle
    );
  }

  /**
   * Unpacks an archive into a bundle.
   *
   * @param archive the compressed archive
   */
  public unpack(archive: Buffer): Bundle {
    return new Bundle(this.tarReader.read(this.gzip.decompress(archive)));
  }
}
