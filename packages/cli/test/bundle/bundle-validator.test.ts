import { describe, expect, it } from 'vitest';
import { BundleValidator } from '../../src/bundle/bundle-validator.js';
import { Bundle } from '../../src/bundle/bundle.js';
import { BundleFixture } from '../support/bundle-fixture.js';

class BundleBuilder {
  public static from(files: Readonly<Record<string, string>>): Bundle {
    return new Bundle(
      Object.entries(files).map(([path, content]) => ({
        path,
        content: Buffer.from(content),
      }))
    );
  }
}

describe('BundleValidator', () => {
  const validator = new BundleValidator();

  it('accepts a valid bundle and counts its concepts', () => {
    const report = validator.validate(BundleBuilder.from(BundleFixture.VALID));
    expect(report.issues).toEqual([]);
    expect(report.conceptCount).toBe(1);
  });

  it('reports invalid frontmatter', () => {
    const report = validator.validate(
      BundleBuilder.from({
        'a.md': '---\ntype: a\ntype: b\n---\n',
        'b.md': '---\ntype: b\n---\n',
      })
    );
    expect(report.issues.map((issue) => issue.rule)).toContain(
      'frontmatter-syntax'
    );
  });

  it('reports reserved files used as concepts and nested index frontmatter', () => {
    const report = validator.validate(
      BundleBuilder.from({
        'index.md': '---\ntype: concept\n---\n',
        'sub/index.md': '---\ntitle: Sub\n---\n',
        'c.md': '---\ntype: c\n---\n',
      })
    );
    expect(report.issues.map((issue) => issue.rule).sort()).toEqual([
      'nested-index-frontmatter',
      'reserved-file',
    ]);
  });

  it('reports links outside the bundle and broken links, ignoring external ones', () => {
    const report = validator.validate(
      BundleBuilder.from({
        'c.md':
          '---\ntype: c\n---\n[out](../other.md) [gone](missing.md) [web](https://example.com) [anchor](#top) [dir](sub)',
        'sub/d.md': '---\ntype: d\n---\n',
      })
    );
    expect(report.issues.map((issue) => issue.rule)).toEqual([
      'link-outside-bundle',
      'broken-link',
    ]);
  });

  it('reports a bundle without concepts', () => {
    expect(
      validator
        .validate(BundleBuilder.from({ 'README.md': '# Readme' }))
        .issues.map((issue) => issue.rule)
    ).toEqual(['no-concepts']);
  });

  it('reports root metadata that is not a string', () => {
    const report = validator.validate(
      BundleBuilder.from({
        'index.md': '---\nokf_version: 0.3\n---\n',
        'c.md': '---\ntype: c\n---\n',
      })
    );
    expect(report.format()).toEqual([
      'index.md: "okf_version" must be a quoted string [index-metadata]',
    ]);
  });
});
