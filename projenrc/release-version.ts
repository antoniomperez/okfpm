import { existsSync, readFileSync } from 'node:fs';

/**
 * The single version shared by every package and plugin of the repository.
 *
 * It is read from a committed JSON file that only the release workflow writes,
 * so that every synthesized manifest carries the version that was last released.
 */
export class ReleaseVersion {
  /**
   * Default name of the committed version file.
   */
  public static readonly FILE_NAME = 'version.json';

  /**
   * Version used before the first release.
   */
  public static readonly INITIAL = '0.0.0';

  /**
   * Reads the version from a committed version file.
   *
   * @param path path of the version file
   * @returns the stored version, or {@link ReleaseVersion.INITIAL} when the file does not exist
   */
  public static fromFile(
    path: string = ReleaseVersion.FILE_NAME
  ): ReleaseVersion {
    if (!existsSync(path)) {
      return new ReleaseVersion(ReleaseVersion.INITIAL);
    }
    const content: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (
      typeof content !== 'object' ||
      content === null ||
      typeof (content as { version?: unknown }).version !== 'string'
    ) {
      throw new Error(`${path} must contain a "version" string.`);
    }
    return new ReleaseVersion((content as { version: string }).version);
  }

  /**
   * @param value the semantic version, such as `1.4.0`
   */
  public constructor(public readonly value: string) {
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(value)) {
      throw new Error(`"${value}" is not a valid semantic version.`);
    }
  }

  /**
   * Whether no release has been made yet.
   */
  public get isInitial(): boolean {
    return this.value === ReleaseVersion.INITIAL;
  }

  /**
   * Returns the version as a string.
   */
  public toString(): string {
    return this.value;
  }
}
