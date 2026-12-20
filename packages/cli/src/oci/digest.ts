import { createHash } from 'node:crypto';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * A content digest in the OCI `<algorithm>:<hex>` form.
 */
export class Digest {
  /**
   * The only algorithm okfpm produces.
   */
  public static readonly ALGORITHM = 'sha256';

  /**
   * Computes the SHA-256 digest of some content.
   *
   * @param content the content to hash
   */
  public static of(content: Uint8Array | string): Digest {
    return new Digest(
      Digest.ALGORITHM,
      createHash(Digest.ALGORITHM).update(content).digest('hex')
    );
  }

  /**
   * Parses a digest string.
   *
   * @param value a digest such as `sha256:2c26b4...`
   */
  public static parse(value: string): Digest {
    const match = Digest.PATTERN.exec(value);
    if (!match) {
      throw new OkfpmError(`"${value}" is not a valid digest.`);
    }
    return new Digest(match[1], match[2]);
  }

  /**
   * Whether a string is a valid digest.
   *
   * @param value the string to test
   */
  public static isDigest(value: string): boolean {
    return Digest.PATTERN.test(value);
  }

  private static readonly PATTERN = /^(sha256|sha512):([a-f0-9]+)$/;

  /**
   * @param algorithm the hash algorithm
   * @param hex the lowercase hexadecimal hash
   */
  public constructor(
    public readonly algorithm: string,
    public readonly hex: string
  ) {}

  /**
   * Whether some content has this digest.
   *
   * @param content the content to check
   */
  public matches(content: Uint8Array): boolean {
    return (
      createHash(this.algorithm).update(content).digest('hex') === this.hex
    );
  }

  /**
   * Whether two digests are equal.
   *
   * @param other the digest to compare with
   */
  public equals(other: Digest): boolean {
    return this.algorithm === other.algorithm && this.hex === other.hex;
  }

  /**
   * Returns the digest in the `<algorithm>:<hex>` form.
   */
  public toString(): string {
    return `${this.algorithm}:${this.hex}`;
  }
}
