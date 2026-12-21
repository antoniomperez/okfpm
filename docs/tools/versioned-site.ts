import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DocsVersion } from './docs-version.js';
import { SiteBuilder } from './site-builder.js';
import { SiteLinkChecker } from './site-link-checker.js';
import { VersionIndex } from './version-index.js';

/**
 * What {@link VersionedSite.publish} did.
 */
export interface Publication {
  /**
   * The directory the version was written to, such as `1.3`.
   */
  readonly version: string;

  /**
   * Whether `latest/` was written too, because the version is the newest one.
   */
  readonly latest: boolean;
}

/**
 * A checkout of the branch GitHub Pages serves, with one directory per documentation version,
 * `latest/` with the newest one, `versions.json` for the version selector and an `index.html`
 * that opens `latest/`. Publishing a version rewrites its own directory and never the others, and
 * fails before anything is written to `versions.json` when a page links to nothing.
 */
export class VersionedSite {
  /**
   * The file that lists the published versions.
   */
  public static readonly INDEX_FILE = 'versions.json';

  /**
   * @param directory the checkout of the pages branch
   * @param basePath the path the site is served under, such as `/okfpm`
   * @param builder builds one version of the site
   */
  public constructor(
    private readonly directory: string,
    private readonly basePath: string,
    private readonly builder: SiteBuilder
  ) {}

  /**
   * Builds and places the documentation of a release.
   *
   * @param release the semantic version of the release, such as `1.3.2`
   */
  public async publish(release: string): Promise<Publication> {
    const version = DocsVersion.fromRelease(release);
    const indexPath = join(this.directory, VersionedSite.INDEX_FILE);
    const index = VersionIndex.parse(
      await readFile(indexPath, 'utf8').catch(() => undefined)
    );
    index.add(version);
    await this.place(version.toString(), version);
    const latest = index.latest!.equals(version);
    if (latest) {
      await this.place(VersionIndex.LATEST, version);
    }
    await writeFile(indexPath, index.toString());
    await writeFile(join(this.directory, '.nojekyll'), '');
    await writeFile(
      join(this.directory, 'index.html'),
      [
        '<!doctype html>',
        '<meta charset="utf-8">',
        `<meta http-equiv="refresh" content="0; url=${this.basePath}/${VersionIndex.LATEST}/">`,
        `<link rel="canonical" href="${this.basePath}/${VersionIndex.LATEST}/">`,
        `<a href="${this.basePath}/${VersionIndex.LATEST}/">Open the documentation</a>`,
        '',
      ].join('\n')
    );
    return { version: version.toString(), latest };
  }

  private async place(name: string, version: DocsVersion): Promise<void> {
    const target = join(this.directory, name);
    await rm(target, { recursive: true, force: true });
    await mkdir(target, { recursive: true });
    const base = `${this.basePath}/${name}/`;
    await this.builder.build(base, target, version.toString());
    const broken = await new SiteLinkChecker(target, base).check();
    if (broken.length > 0) {
      throw new Error(
        [
          `The documentation of ${version.toString()} has broken links:`,
          ...broken.map((link) => `  ${link.page} -> ${link.href}`),
        ].join('\n')
      );
    }
  }
}
