import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Bundle } from '../../src/bundle/bundle.js';
import { Digest } from '../../src/oci/digest.js';
import { OciReference } from '../../src/oci/oci-reference.js';
import { AgentInstructions } from '../../src/project/agent-instructions.js';
import {
  BundleRequirement,
  RequirementKind,
} from '../../src/project/bundle-requirement.js';
import { ContentDigest } from '../../src/project/content-digest.js';
import { ManagedBlock } from '../../src/project/managed-block.js';
import { LockedBundle, ProjectLock } from '../../src/project/project-lock.js';
import { ProjectManifest } from '../../src/project/project-manifest.js';
import { VersionResolver } from '../../src/project/version-resolver.js';

describe('BundleRequirement', () => {
  it('parses ranges and tags', () => {
    const range = BundleRequirement.parse(
      'runbooks',
      'ghcr.io/acme/runbooks:^1.2'
    );
    expect([range.repository.name, range.selector, range.kind]).toEqual([
      'ghcr.io/acme/runbooks',
      '^1.2',
      RequirementKind.RANGE,
    ]);
    expect(
      BundleRequirement.parse('runbooks', 'ghcr.io/acme/runbooks:1.2.3').kind
    ).toBe(RequirementKind.TAG);
    expect(
      BundleRequirement.parse('runbooks', 'ghcr.io/acme/runbooks:latest').kind
    ).toBe(RequirementKind.TAG);
    expect(range.specification).toBe('ghcr.io/acme/runbooks:^1.2');
  });

  it('derives the default name from the repository', () => {
    expect(
      BundleRequirement.defaultName('europe-docker.pkg.dev/p/r/gcp-security:^2')
    ).toBe('gcp-security');
  });

  it('rejects requirements without a version, digests and invalid names', () => {
    expect(() => BundleRequirement.parse('a', 'ghcr.io/acme/runbooks')).toThrow(
      /must name a version/
    );
    expect(() =>
      BundleRequirement.parse(
        'a',
        `ghcr.io/acme/runbooks@${Digest.of('x').toString()}`
      )
    ).toThrow(/must name a version/);
    expect(() =>
      BundleRequirement.parse('Bad Name', 'ghcr.io/acme/runbooks:1')
    ).toThrow(/not a valid bundle name/);
  });
});

describe('VersionResolver', () => {
  const resolver = new VersionResolver();
  const tags = ['1.0.0', '1.2.0', 'v1.3.1', '2.0.0', 'latest', '1.4.0-rc.1'];

  it('picks the highest tag that satisfies a range, ignoring pre-releases and non-semver tags', () => {
    expect(
      resolver.resolve(
        BundleRequirement.parse('a', 'ghcr.io/acme/a:^1.2'),
        tags
      )
    ).toBe('v1.3.1');
    expect(
      resolver.resolve(BundleRequirement.parse('a', 'ghcr.io/acme/a:>=2'), tags)
    ).toBe('2.0.0');
  });

  it('uses a tag as is', () => {
    expect(
      resolver.resolve(
        BundleRequirement.parse('a', 'ghcr.io/acme/a:latest'),
        tags
      )
    ).toBe('latest');
  });

  it('picks the latest release tag whatever the requirement', () => {
    expect(resolver.latest(tags)).toBe('2.0.0');
    expect(resolver.latest([...tags, 'v2.1.0', '3.0.0-beta.1'])).toBe('v2.1.0');
    expect(resolver.latest(['latest', 'main'])).toBeUndefined();
  });

  it('reports a range or tag that matches nothing', () => {
    expect(() =>
      resolver.resolve(BundleRequirement.parse('a', 'ghcr.io/acme/a:^3'), tags)
    ).toThrow(/satisfies "\^3"/);
    expect(() =>
      resolver.resolve(
        BundleRequirement.parse('a', 'ghcr.io/acme/a:9.9.9'),
        tags
      )
    ).toThrow(/no tag "9.9.9"/);
  });
});

describe('ContentDigest', () => {
  const digest = new ContentDigest();
  const bundle = (files: Record<string, string>): Bundle =>
    new Bundle(
      Object.entries(files).map(([path, content]) => ({
        path,
        content: Buffer.from(content),
      }))
    );

  it('depends on the paths and contents only', () => {
    expect(
      digest
        .of(bundle({ 'a.md': 'a', 'b.md': 'b' }))
        .equals(digest.of(bundle({ 'b.md': 'b', 'a.md': 'a' })))
    ).toBe(true);
    expect(
      digest
        .of(bundle({ 'a.md': 'a' }))
        .equals(digest.of(bundle({ 'a.md': 'changed' })))
    ).toBe(false);
  });

  it('lists modified, added and removed files', () => {
    expect(
      digest.compare(
        bundle({ 'a.md': 'a', 'b.md': 'b' }),
        bundle({ 'a.md': 'x', 'c.md': 'c' })
      )
    ).toEqual({
      modified: ['a.md'],
      added: ['c.md'],
      removed: ['b.md'],
    });
  });
});

describe('ManagedBlock', () => {
  const block = new ManagedBlock('<!-- begin -->', '<!-- end -->');

  it('appends the block, then replaces only its content', () => {
    const first = block.apply('# Project\n\nNotes.\n', ['one']);
    expect(first).toBe(
      '# Project\n\nNotes.\n\n<!-- begin -->\none\n<!-- end -->\n'
    );
    const second = block.apply(`${first}\nMore notes.\n`, ['two']);
    expect(second).toBe(
      '# Project\n\nNotes.\n\n<!-- begin -->\ntwo\n<!-- end -->\n\nMore notes.\n'
    );
  });

  it('creates the content of an empty file', () => {
    expect(block.apply('', ['only'])).toBe(
      '<!-- begin -->\nonly\n<!-- end -->\n'
    );
  });
});

describe('ProjectManifest and ProjectLock', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'okfpm-files-'));
  });

  afterEach(async () => rm(directory, { recursive: true, force: true }));

  it('round-trip through YAML', async () => {
    const manifestPath = join(directory, 'okfpm.yaml');
    const manifest = new ProjectManifest(
      [BundleRequirement.parse('runbooks', 'ghcr.io/acme/runbooks:^1.2')],
      ['AGENTS.md']
    );
    await manifest.save(manifestPath);
    expect(await readFile(manifestPath, 'utf8')).toBe(
      'bundles:\n  runbooks: ghcr.io/acme/runbooks:^1.2\nagentsFiles:\n  - AGENTS.md\n'
    );
    const loaded = await ProjectManifest.load(manifestPath);
    expect(loaded.get('runbooks')?.specification).toBe(
      'ghcr.io/acme/runbooks:^1.2'
    );

    const lockPath = join(directory, 'okfpm.lock');
    const reference = OciReference.parse(
      'ghcr.io/acme/runbooks:1.2.3'
    ).withDigest(Digest.of('manifest'));
    await new ProjectLock([
      new LockedBundle(
        'runbooks',
        'ghcr.io/acme/runbooks:^1.2',
        reference,
        Digest.of('layer'),
        Digest.of('content'),
        'Runbooks'
      ),
    ]).save(lockPath);
    const entry = (await ProjectLock.load(lockPath)).get('runbooks')!;
    expect(entry.reference.toString()).toBe(reference.toString());
    expect(entry.archive.equals(Digest.of('layer'))).toBe(true);
    expect(entry.title).toBe('Runbooks');
  });

  it('keeps the bundles the project writes, normalized, and leaves the key out when there are none', async () => {
    const manifestPath = join(directory, 'okfpm.yaml');
    const manifest = new ProjectManifest([], ['AGENTS.md']);
    manifest.addAuthored('./wiki/');
    manifest.addAuthored('docs\\knowledge');
    manifest.addAuthored('wiki');
    await manifest.save(manifestPath);
    expect(await readFile(manifestPath, 'utf8')).toBe(
      'bundles: {}\nauthored:\n  - docs/knowledge\n  - wiki\nagentsFiles:\n  - AGENTS.md\n'
    );
    expect((await ProjectManifest.load(manifestPath)).authored).toEqual([
      'docs/knowledge',
      'wiki',
    ]);

    for (const invalid of [
      '',
      '.',
      '/srv/wiki',
      '../wiki',
      'a/../b',
      '.okf/wiki',
      'C:/wiki',
    ]) {
      expect(() => ProjectManifest.authoredDirectory(invalid)).toThrow(
        /inside the project and outside .okf/
      );
    }
    await writeFile(manifestPath, 'bundles: {}\nauthored:\n  - 3\n');
    await expect(ProjectManifest.load(manifestPath)).rejects.toThrow(
      /every entry of "authored"/
    );
  });

  it('report a missing manifest and an unknown lock format', async () => {
    await expect(
      ProjectManifest.load(join(directory, 'missing.yaml'))
    ).rejects.toThrow(/okfpm init/);
    const lockPath = join(directory, 'okfpm.lock');
    await new ProjectLock().save(lockPath);
    expect((await ProjectLock.load(lockPath)).bundles).toEqual([]);
    await rm(lockPath);
    expect((await ProjectLock.load(lockPath)).bundles).toEqual([]);
  });
});

describe('AgentInstructions', () => {
  const instructions = new AgentInstructions();
  const text = (consumes: boolean, authored: string[]): string =>
    instructions.lines({ consumes, authored }).join('\n');

  it('gives a consumer the rules to read installed bundles only', () => {
    const consumer = text(false, []);
    expect(consumer).toContain('### Installed bundles');
    expect(consumer).toContain('`human-reviewed`');
    expect(consumer).toContain('follow `superseded_by`');
    expect(consumer).toContain('Never edit files under `.okf/<bundle>/`');
    expect(consumer).not.toContain('### Bundles written in this project');
  });

  it('gives a project that only writes bundles the rules to write them', () => {
    const author = text(false, ['wiki']);
    expect(author).not.toContain('### Installed bundles');
    expect(author).toContain(
      '`wiki/` is an OKF bundle written in this project, which is its source of truth: edit it directly.'
    );
    expect(author).toContain('Never record a verification.');
    expect(author).toContain('never infer an id from the machine');
    expect(author).toContain('okfpm validate --strict <directory>');
  });

  it('gives a project that consumes and writes both sets of rules', () => {
    const both = text(true, ['docs/knowledge', 'wiki']);
    expect(both).toContain('### Installed bundles');
    expect(both).toContain(
      '`docs/knowledge/`, `wiki/` are OKF bundles written in this project, which are their source of truth: edit them directly.'
    );
  });
});
