import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SiteBuilder } from '../tools/site-builder.js';
import { VersionedSite } from '../tools/versioned-site.js';

class FakeSiteBuilder implements SiteBuilder {
  public readonly builds: string[] = [];

  public constructor(private readonly link = 'guides/') {}

  public async build(
    base: string,
    outDir: string,
    version: string
  ): Promise<void> {
    this.builds.push(`${base} ${version}`);
    await mkdir(join(outDir, 'guides'), { recursive: true });
    await writeFile(
      join(outDir, 'index.html'),
      `<a href="${this.link}">Guides</a>`
    );
    await writeFile(
      join(outDir, 'guides', 'index.html'),
      `<a href="../">Home</a> ${version}`
    );
  }
}

describe('VersionedSite', () => {
  let pages: string;

  beforeEach(async () => {
    pages = await mkdtemp(join(tmpdir(), 'okfpm-pages-'));
  });

  afterEach(async () => rm(pages, { recursive: true, force: true }));

  it('places each minor version in its own directory and the newest also in latest/', async () => {
    const builder = new FakeSiteBuilder();
    const site = new VersionedSite(pages, '/okfpm', builder);

    expect(await site.publish('1.2.0')).toEqual({
      version: '1.2',
      latest: true,
    });
    expect(await site.publish('1.3.0')).toEqual({
      version: '1.3',
      latest: true,
    });
    expect(await site.publish('1.2.1')).toEqual({
      version: '1.2',
      latest: false,
    });

    expect(builder.builds).toEqual([
      '/okfpm/1.2/ 1.2',
      '/okfpm/latest/ 1.2',
      '/okfpm/1.3/ 1.3',
      '/okfpm/latest/ 1.3',
      '/okfpm/1.2/ 1.2',
    ]);
    expect((await readdir(pages)).sort()).toEqual([
      '.nojekyll',
      '1.2',
      '1.3',
      'index.html',
      'latest',
      'versions.json',
    ]);
    expect(
      JSON.parse(await readFile(join(pages, 'versions.json'), 'utf8'))
    ).toEqual([
      { version: '1.3', aliases: ['latest'] },
      { version: '1.2', aliases: [] },
    ]);
    expect(
      await readFile(join(pages, 'latest', 'guides', 'index.html'), 'utf8')
    ).toContain('1.3');
    expect(await readFile(join(pages, 'index.html'), 'utf8')).toContain(
      'url=/okfpm/latest/'
    );
  });

  it('refuses a version whose pages link to nothing, before listing it', async () => {
    const site = new VersionedSite(
      pages,
      '/okfpm',
      new FakeSiteBuilder('missing/')
    );
    await expect(site.publish('1.0.0')).rejects.toThrow(
      '/okfpm/1.0/ -> missing/'
    );
    await expect(
      readFile(join(pages, 'versions.json'), 'utf8')
    ).rejects.toThrow();
  });
});
