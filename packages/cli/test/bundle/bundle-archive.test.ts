import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BundleArchive } from '../../src/bundle/bundle-archive.js';
import { BundleReader } from '../../src/bundle/bundle-reader.js';
import { BundleWriter } from '../../src/bundle/bundle-writer.js';
import { Bundle } from '../../src/bundle/bundle.js';
import { BundleFixture } from '../support/bundle-fixture.js';

describe('BundleArchive', () => {
  const archive = new BundleArchive();
  const reader = new BundleReader();
  let fixture: BundleFixture;

  afterEach(async () => fixture?.dispose());

  it('gives the same digest to the same content read twice', async () => {
    fixture = await BundleFixture.create();
    const first = archive.pack(await reader.read(fixture.bundleDirectory));
    const second = archive.pack(await reader.read(fixture.bundleDirectory));
    expect(first.digest.toString()).toBe(second.digest.toString());
    expect(first.digest.toString()).toMatch(/^sha256:[a-f0-9]{64}$/);
  });

  it('changes the digest when the content changes', async () => {
    fixture = await BundleFixture.create();
    const before = archive.pack(await reader.read(fixture.bundleDirectory));
    await fixture.write('ops/restart.md', '---\ntype: procedure\n---\nchanged');
    const after = archive.pack(await reader.read(fixture.bundleDirectory));
    expect(after.digest.equals(before.digest)).toBe(false);
  });

  it('unpacks what it packs', async () => {
    fixture = await BundleFixture.create();
    const bundle = await reader.read(fixture.bundleDirectory);
    expect(archive.unpack(archive.pack(bundle).archive).entries).toEqual(
      bundle.entries
    );
  });

  it('refuses to pack an empty bundle', () => {
    expect(() => archive.pack(new Bundle([]))).toThrow(/empty/);
  });
});

describe('BundleWriter', () => {
  const writer = new BundleWriter();
  let fixture: BundleFixture;

  afterEach(async () => fixture?.dispose());

  it('writes the files, read-only when asked', async () => {
    fixture = await BundleFixture.create({});
    const target = join(fixture.root, 'out');
    await writer.write(
      new Bundle([{ path: 'a/b.md', content: Buffer.from('b') }]),
      target,
      { readOnly: true }
    );
    expect(await readFile(join(target, 'a/b.md'), 'utf8')).toBe('b');
    expect(
      (await stat(join(target, 'a/b.md'))).mode.toString(8).slice(-3)
    ).toBe('444');
  });

  it('refuses a directory that is not empty unless forced', async () => {
    fixture = await BundleFixture.create({ 'old.md': 'old' });
    const bundle = new Bundle([
      { path: 'new.md', content: Buffer.from('new') },
    ]);
    await expect(writer.write(bundle, fixture.bundleDirectory)).rejects.toThrow(
      /not empty/
    );
    await writer.write(bundle, fixture.bundleDirectory, { force: true });
    expect(
      (await new BundleReader().read(fixture.bundleDirectory)).paths
    ).toEqual(['new.md']);
  });

  it('refuses paths that escape the target', async () => {
    fixture = await BundleFixture.create({});
    for (const path of ['../escape.md', '/abs.md', 'a//b.md']) {
      await expect(
        writer.write(
          new Bundle([{ path, content: Buffer.from('x') }]),
          join(fixture.root, 'out'),
          { force: true }
        )
      ).rejects.toThrow(/unsafe path/);
    }
  });
});
