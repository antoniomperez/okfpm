import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

/**
 * A link of a page whose target is not part of the site.
 */
export interface BrokenLink {
  /**
   * The page, as served, such as `/okfpm/1.3/guides/consuming/`.
   */
  readonly page: string;

  /**
   * The link, as written in the page.
   */
  readonly href: string;
}

/**
 * Checks a built site: every internal `href` and `src` of every HTML page must lead to a file of
 * the site. Relative links are resolved against their page, so the check works whatever path the
 * site is served under.
 */
export class SiteLinkChecker {
  private static readonly ATTRIBUTE = /\s(?:href|src)="([^"]*)"/g;

  private static readonly EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

  /**
   * @param directory the directory of the built site
   * @param base the path the site is served under, such as `/okfpm/1.3/`
   */
  public constructor(
    private readonly directory: string,
    private readonly base: string
  ) {}

  /**
   * Returns every broken link of the site, page by page.
   */
  public async check(): Promise<BrokenLink[]> {
    const base = this.base.endsWith('/') ? this.base : `${this.base}/`;
    const broken: BrokenLink[] = [];
    for (const file of await this.pages(this.directory)) {
      const page = `${base}${relative(this.directory, file)
        .split(sep)
        .join('/')
        .replace(/(^|\/)index\.html$/, '$1')}`;
      const html = await readFile(file, 'utf8');
      for (const match of html.matchAll(SiteLinkChecker.ATTRIBUTE)) {
        const href = match[1].replaceAll('&amp;', '&');
        if (href === '' || SiteLinkChecker.EXTERNAL.test(href)) {
          continue;
        }
        const target = new URL(href, `https://site.invalid${page}`).pathname;
        if (
          !target.startsWith(base) ||
          !(await this.exists(target.slice(base.length)))
        ) {
          broken.push({ page, href });
        }
      }
    }
    return broken;
  }

  private async exists(path: string): Promise<boolean> {
    const decoded = decodeURIComponent(path);
    for (const candidate of [
      decoded,
      join(decoded, 'index.html'),
      `${decoded}.html`,
    ]) {
      const found = await stat(join(this.directory, candidate)).then(
        (entry) => entry.isFile(),
        () => false
      );
      if (found) {
        return true;
      }
    }
    return false;
  }

  private async pages(directory: string): Promise<string[]> {
    const entries = await readdir(directory, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await this.pages(path)));
      } else if (entry.name.endsWith('.html')) {
        files.push(path);
      }
    }
    return files.sort();
  }
}
