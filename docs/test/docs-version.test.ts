import { describe, expect, it } from 'vitest';
import { DocsVersion } from '../tools/docs-version.js';
import { VersionIndex } from '../tools/version-index.js';

describe('DocsVersion', () => {
  it('keeps the major and minor version of a release', () => {
    expect(DocsVersion.fromRelease('1.3.2').toString()).toBe('1.3');
    expect(DocsVersion.fromRelease('v0.12.0').toString()).toBe('0.12');
    expect(DocsVersion.fromRelease('2.0.0-rc.1').toString()).toBe('2.0');
    expect(() => DocsVersion.fromRelease('1.3')).toThrow(/semantic version/);
    expect(() => DocsVersion.parse('latest')).toThrow(/such as 1.3/);
  });

  it('orders versions by number, not by text', () => {
    expect(
      DocsVersion.parse('1.10').compare(DocsVersion.parse('1.9'))
    ).toBeGreaterThan(0);
    expect(
      DocsVersion.parse('2.0').compare(DocsVersion.parse('1.10'))
    ).toBeGreaterThan(0);
    expect(
      DocsVersion.parse('1.3').equals(DocsVersion.fromRelease('1.3.7'))
    ).toBe(true);
  });
});

describe('VersionIndex', () => {
  it('lists every version once, newest first, with latest on the newest', () => {
    const index = VersionIndex.parse(
      JSON.stringify([
        { version: '1.9', aliases: ['latest'] },
        { version: '1.2', aliases: [] },
      ])
    );
    index.add(DocsVersion.parse('1.10'));
    index.add(DocsVersion.parse('1.9'));
    expect(index.entries()).toEqual([
      { version: '1.10', aliases: ['latest'] },
      { version: '1.9', aliases: [] },
      { version: '1.2', aliases: [] },
    ]);
    expect(index.latest?.toString()).toBe('1.10');
  });

  it('starts empty and rejects a file that is not a list of versions', () => {
    expect(VersionIndex.parse(undefined).latest).toBeUndefined();
    expect(VersionIndex.parse('').entries()).toEqual([]);
    expect(() => VersionIndex.parse('{}')).toThrow(/list of versions/);
    expect(() => VersionIndex.parse('[{}]')).toThrow(/needs a "version"/);
  });
});
