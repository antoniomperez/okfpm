import { DocsVersion } from './docs-version.js';

/**
 * A published version, as `versions.json` lists it for the version selector.
 */
export interface PublishedVersion {
  /**
   * The version, which is its directory, such as `1.3`.
   */
  readonly version: string;

  /**
   * The other directories that serve it, such as `latest`.
   */
  readonly aliases: readonly string[];
}

/**
 * The published versions of the documentation, stored in `versions.json` at the root of the
 * site, newest first.
 */
export class VersionIndex {
  /**
   * The alias of the newest version.
   */
  public static readonly LATEST = 'latest';

  /**
   * Reads the index of a site.
   *
   * @param text the content of `versions.json`, or nothing for a site without versions yet
   */
  public static parse(text?: string): VersionIndex {
    if (text === undefined || text.trim() === '') {
      return new VersionIndex([]);
    }
    const entries: unknown = JSON.parse(text);
    if (!Array.isArray(entries)) {
      throw new Error('versions.json must be a list of versions.');
    }
    return new VersionIndex(
      entries.map((entry: { version?: unknown }) => {
        if (typeof entry?.version !== 'string') {
          throw new Error('Every entry of versions.json needs a "version".');
        }
        return DocsVersion.parse(entry.version);
      })
    );
  }

  private readonly versions: DocsVersion[] = [];

  /**
   * @param versions the published versions, in any order
   */
  public constructor(versions: readonly DocsVersion[]) {
    for (const version of versions) {
      this.add(version);
    }
  }

  /**
   * The newest published version, if any.
   */
  public get latest(): DocsVersion | undefined {
    return this.versions[0];
  }

  /**
   * Adds a version, once.
   *
   * @param version the version
   */
  public add(version: DocsVersion): void {
    if (this.versions.some((published) => published.equals(version))) {
      return;
    }
    this.versions.push(version);
    this.versions.sort((left, right) => right.compare(left));
  }

  /**
   * The entries of `versions.json`, newest first, with the `latest` alias on the newest.
   */
  public entries(): PublishedVersion[] {
    return this.versions.map((version, index) => ({
      version: version.toString(),
      aliases: index === 0 ? [VersionIndex.LATEST] : [],
    }));
  }

  /**
   * The content of `versions.json`.
   */
  public toString(): string {
    return `${JSON.stringify(this.entries(), undefined, 2)}\n`;
  }
}
