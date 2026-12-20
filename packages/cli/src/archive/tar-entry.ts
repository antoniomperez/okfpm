/**
 * A regular file stored in a tar archive.
 */
export interface TarEntry {
  /**
   * Relative POSIX path of the file inside the archive.
   */
  readonly path: string;

  /**
   * Content of the file.
   */
  readonly content: Buffer;
}
