import { describe, expect, it } from 'vitest';
import { ReleaseNotesPage } from '../tools/release-notes-page.js';
import { Release, ReleaseSource } from '../tools/release-source.js';

class FakeReleaseSource implements ReleaseSource {
  public constructor(private readonly list: Release[]) {}

  public async releases(): Promise<Release[]> {
    return this.list;
  }
}

describe('ReleaseNotesPage', () => {
  const repository = 'https://github.com/acme/okfpm/';

  it('lists every release newest first with a link to its changelog', async () => {
    const page = await new ReleaseNotesPage(
      new FakeReleaseSource([
        { tag: 'v0.9.0', date: '2026-10-01' },
        { tag: 'v0.10.0', date: '2026-12-01' },
        { tag: 'v0.10.0-rc.1', date: '2026-11-20' },
        { tag: 'v0.10.1', date: '2026-12-20' },
      ]),
      repository
    ).render();
    expect(page.startsWith('---\ntitle: Release notes\n')).toBe(true);
    expect(page).toContain(ReleaseNotesPage.GENERATED_NOTICE);
    expect(page).toContain('describes the latest release, v0.10.1.');
    expect(page).toContain(
      [
        '| v0.10.1 | 2026-12-20 | [v0.10.1 changelog](https://github.com/acme/okfpm/releases/tag/v0.10.1) |',
        '| v0.10.0 | 2026-12-01 | [v0.10.0 changelog](https://github.com/acme/okfpm/releases/tag/v0.10.0) |',
        '| v0.10.0-rc.1 | 2026-11-20 | [v0.10.0-rc.1 changelog](https://github.com/acme/okfpm/releases/tag/v0.10.0-rc.1) |',
        '| v0.9.0 | 2026-10-01 | [v0.9.0 changelog](https://github.com/acme/okfpm/releases/tag/v0.9.0) |',
      ].join('\n')
    );
    expect(page).toContain('[GitHub](https://github.com/acme/okfpm/releases)');
  });

  it('says so when nothing has been released yet', async () => {
    const page = await new ReleaseNotesPage(
      new FakeReleaseSource([]),
      repository
    ).render();
    expect(page).toContain('No version of okfpm has been released yet.');
    expect(page).not.toContain('| Version |');
  });
});
