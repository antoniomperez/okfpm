/**
 * The version of the documentation that a release publishes: its major and minor version, so
 * every patch release replaces the documentation of its minor version.
 */
export class DocsVersion {
  /**
   * The documentation version of a release.
   *
   * @param release the semantic version of the release, such as `1.3.2` or `v1.3.2`
   */
  public static fromRelease(release: string): DocsVersion {
    const match = /^v?(\d+)\.(\d+)\.\d+(?:[-+].*)?$/.exec(release.trim());
    if (!match) {
      throw new Error(`"${release}" is not a semantic version.`);
    }
    return new DocsVersion(Number(match[1]), Number(match[2]));
  }

  /**
   * Parses a documentation version, such as `1.3`.
   *
   * @param text the version
   */
  public static parse(text: string): DocsVersion {
    const match = /^(\d+)\.(\d+)$/.exec(text.trim());
    if (!match) {
      throw new Error(`"${text}" is not a documentation version such as 1.3.`);
    }
    return new DocsVersion(Number(match[1]), Number(match[2]));
  }

  /**
   * @param major the major version
   * @param minor the minor version
   */
  public constructor(
    public readonly major: number,
    public readonly minor: number
  ) {}

  /**
   * Compares two versions: negative when this one is older, positive when newer, zero when equal.
   *
   * @param other the other version
   */
  public compare(other: DocsVersion): number {
    return this.major - other.major || this.minor - other.minor;
  }

  /**
   * Whether both versions are the same.
   *
   * @param other the other version
   */
  public equals(other: DocsVersion): boolean {
    return this.compare(other) === 0;
  }

  /**
   * The version as its directory names it, such as `1.3`.
   */
  public toString(): string {
    return `${this.major}.${this.minor}`;
  }
}
