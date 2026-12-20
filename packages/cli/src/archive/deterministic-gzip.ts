import { constants, gunzipSync, gzipSync } from 'node:zlib';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * Compresses with gzip so that the same input always produces the same output.
 *
 * The header carries no file name and no modification time, and its operating system
 * byte is set to "unknown" so the output does not depend on the platform.
 */
export class DeterministicGzip {
  private static readonly OS_BYTE_OFFSET = 9;
  private static readonly OS_UNKNOWN = 0xff;

  /**
   * Compresses some data.
   *
   * @param data the data to compress
   */
  public compress(data: Buffer): Buffer {
    const compressed = gzipSync(data, { level: constants.Z_BEST_COMPRESSION });
    compressed.writeUInt32LE(0, 4);
    compressed[DeterministicGzip.OS_BYTE_OFFSET] = DeterministicGzip.OS_UNKNOWN;
    return compressed;
  }

  /**
   * Decompresses some gzip data.
   *
   * @param data the compressed data
   * @param maxOutputLength the largest decompressed size accepted
   */
  public decompress(
    data: Buffer,
    maxOutputLength: number = 1024 * 1024 * 1024
  ): Buffer {
    try {
      return gunzipSync(data, { maxOutputLength });
    } catch (error) {
      throw new OkfpmError(
        `The archive could not be decompressed: ${(error as Error).message}`
      );
    }
  }
}
