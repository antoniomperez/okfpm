import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Digest } from '../oci/digest.js';

/**
 * A content-addressed cache of downloaded bundle archives, shared by every project of the user.
 */
export class BlobCache {
  /**
   * The cache directory for an environment: `OKFPM_CACHE_DIR`, else `$XDG_CACHE_HOME/okfpm`, else `~/.cache/okfpm`.
   *
   * @param environment the environment variables to read
   */
  public static defaultDirectory(
    environment: NodeJS.ProcessEnv = process.env
  ): string {
    return (
      environment.OKFPM_CACHE_DIR ??
      join(environment.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'okfpm')
    );
  }

  /**
   * @param directory the cache directory
   */
  public constructor(
    private readonly directory: string = BlobCache.defaultDirectory()
  ) {}

  /**
   * Returns a cached blob, if it is cached and still matches its digest.
   *
   * @param digest the blob digest
   */
  public async get(digest: Digest): Promise<Buffer | undefined> {
    const content = await readFile(this.path(digest)).catch(() => undefined);
    return content && digest.matches(content) ? content : undefined;
  }

  /**
   * Stores a blob under its digest.
   *
   * @param content the blob content
   */
  public async put(content: Buffer): Promise<Digest> {
    const digest = Digest.of(content);
    const target = this.path(digest);
    await mkdir(join(this.directory, 'blobs', digest.algorithm), {
      recursive: true,
    });
    const temporary = `${target}.${process.pid}.tmp`;
    await writeFile(temporary, content);
    await rename(temporary, target);
    return digest;
  }

  private path(digest: Digest): string {
    return join(this.directory, 'blobs', digest.algorithm, digest.hex);
  }
}
