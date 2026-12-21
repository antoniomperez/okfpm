import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/**
 * Builds the documentation site for one place where it is served.
 */
export interface SiteBuilder {
  /**
   * Builds the site.
   *
   * @param base the path the site is served under, such as `/okfpm/1.3/`
   * @param outDir the directory to write the site to
   * @param version the documented version, shown by the version selector
   */
  build(base: string, outDir: string, version: string): Promise<void>;
}

/**
 * Builds the site with `astro build`, passing the base path, the output directory and the version
 * through the environment variables `astro.config.mjs` reads.
 */
export class AstroSiteBuilder implements SiteBuilder {
  private readonly run = promisify(execFile);

  /**
   * @param directory the directory of the documentation project
   */
  public constructor(private readonly directory: string) {}

  /**
   * {@inheritDoc SiteBuilder.build}
   */
  public async build(
    base: string,
    outDir: string,
    version: string
  ): Promise<void> {
    await this.run('astro', ['build'], {
      cwd: this.directory,
      env: {
        ...process.env,
        OKFPM_DOCS_BASE: base,
        OKFPM_DOCS_OUT_DIR: outDir,
        PUBLIC_OKFPM_DOCS_VERSION: version,
      },
      maxBuffer: 64 * 1024 * 1024,
    });
  }
}
