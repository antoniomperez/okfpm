import { Bundle } from '../bundle/bundle.js';
import { Digest } from '../oci/digest.js';

/**
 * The difference between two versions of the files of a bundle.
 */
export interface ContentChanges {
  /**
   * Files whose content changed.
   */
  readonly modified: readonly string[];

  /**
   * Files that were added.
   */
  readonly added: readonly string[];

  /**
   * Files that were removed.
   */
  readonly removed: readonly string[];
}

/**
 * Computes a digest of the files of a bundle that does not depend on how they were archived,
 * so an installed bundle can be checked against its lock entry.
 */
export class ContentDigest {
  /**
   * Computes the content digest of a bundle: the SHA-256 of its sorted `<file digest>  <path>` lines.
   *
   * @param bundle the bundle
   */
  public of(bundle: Bundle): Digest {
    const lines = bundle.entries.map(
      (entry) => `${Digest.of(entry.content).hex}  ${entry.path}\n`
    );
    return Digest.of(lines.join(''));
  }

  /**
   * Lists the files that differ between an expected and an actual bundle.
   *
   * @param expected the bundle as it was installed
   * @param actual the bundle as it is on disk
   */
  public compare(expected: Bundle, actual: Bundle): ContentChanges {
    const expectedFiles = new Map(
      expected.entries.map((entry) => [
        entry.path,
        Digest.of(entry.content).hex,
      ])
    );
    const actualFiles = new Map(
      actual.entries.map((entry) => [entry.path, Digest.of(entry.content).hex])
    );
    return {
      modified: [...actualFiles.keys()].filter(
        (path) =>
          expectedFiles.has(path) &&
          expectedFiles.get(path) !== actualFiles.get(path)
      ),
      added: [...actualFiles.keys()].filter((path) => !expectedFiles.has(path)),
      removed: [...expectedFiles.keys()].filter(
        (path) => !actualFiles.has(path)
      ),
    };
  }
}
