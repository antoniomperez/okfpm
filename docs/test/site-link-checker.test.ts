import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SiteLinkChecker } from '../tools/site-link-checker.js';

describe('SiteLinkChecker', () => {
  let site: string;

  beforeEach(async () => {
    site = await mkdtemp(join(tmpdir(), 'okfpm-site-'));
    await mkdir(join(site, 'guides', 'consuming'), { recursive: true });
    await mkdir(join(site, '_astro'), { recursive: true });
    await writeFile(join(site, '_astro', 'page.css'), '');
    await writeFile(
      join(site, 'index.html'),
      [
        '<link href="/okfpm/1.3/_astro/page.css" rel="stylesheet">',
        '<a href="guides/consuming/#install">Consuming</a>',
        '<a href="https://example.com/">External</a>',
        '<a href="#top">Top</a>',
        '<a href="mailto:someone@example.com">Mail</a>',
      ].join('\n')
    );
    await writeFile(
      join(site, 'guides', 'consuming', 'index.html'),
      '<a href="../../">Home</a> <a href="../writing/">Writing</a> <img src="/okfpm/other/logo.svg">'
    );
  });

  afterEach(async () => rm(site, { recursive: true, force: true }));

  it('resolves relative and absolute links against the base of the site', async () => {
    expect(await new SiteLinkChecker(site, '/okfpm/1.3/').check()).toEqual([
      { page: '/okfpm/1.3/guides/consuming/', href: '../writing/' },
      { page: '/okfpm/1.3/guides/consuming/', href: '/okfpm/other/logo.svg' },
    ]);
  });
});
