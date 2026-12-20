import { symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BundleReader } from '../../src/bundle/bundle-reader.js';
import { BundleFixture } from '../support/bundle-fixture.js';

describe('BundleReader', () => {
  const reader = new BundleReader();
  let fixture: BundleFixture;

  afterEach(async () => fixture.dispose());

  it('reads every file with POSIX paths, sorted', async () => {
    fixture = await BundleFixture.create();
    const bundle = await reader.read(fixture.bundleDirectory);
    expect(bundle.paths).toEqual([
      'README.md',
      'index.md',
      'ops/index.md',
      'ops/restart.md',
    ]);
  });

  it('excludes dot-prefixed files and directories', async () => {
    fixture = await BundleFixture.create({
      'index.md': '# Index\n',
      '.okfpm.yaml': 'hidden',
      '.git/config': 'hidden',
      'docs/.draft.md': 'hidden',
    });
    expect((await reader.read(fixture.bundleDirectory)).paths).toEqual([
      'index.md',
    ]);
  });

  it('does not follow symbolic links that leave the bundle', async () => {
    fixture = await BundleFixture.create({
      'index.md': '# Index\n',
      'notes.md': 'inside',
    });
    await writeFile(join(fixture.root, 'secret.md'), 'outside');
    await symlink(
      join(fixture.root, 'secret.md'),
      join(fixture.bundleDirectory, 'leak.md')
    );
    await symlink(
      join(fixture.bundleDirectory, 'notes.md'),
      join(fixture.bundleDirectory, 'alias.md')
    );
    const bundle = await reader.read(fixture.bundleDirectory);
    expect(bundle.paths).toEqual(['alias.md', 'index.md', 'notes.md']);
    expect(bundle.text('alias.md')).toBe('inside');
  });

  it('reports a missing directory', async () => {
    fixture = await BundleFixture.create({});
    await expect(reader.read(join(fixture.root, 'missing'))).rejects.toThrow(
      /does not exist/
    );
  });
});
