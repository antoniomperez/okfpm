import { chmod, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BundleFixture } from './support/bundle-fixture.js';
import { BundledCli } from './support/bundled-cli.js';

const registry = process.env.OKFPM_TEST_REGISTRY;

describe.skipIf(!registry || !BundledCli.isBuilt)(
  'bundled CLI against a real OCI registry',
  () => {
    let fixture: BundleFixture;

    afterEach(async () => fixture?.dispose());

    it('pushes, inspects and pulls a bundle byte for byte', async () => {
      fixture = await BundleFixture.create();
      const reference = `${registry}/okfpm-test/runbooks:${Date.now()}`;
      const pushed = await BundledCli.exec(
        'push',
        fixture.bundleDirectory,
        reference,
        '--plain-http'
      );
      expect(pushed.stdout).toMatch(/^Pushed .+@sha256:[a-f0-9]{64}/);

      const inspected = await BundledCli.exec(
        'inspect',
        reference,
        '--json',
        '--plain-http'
      );
      expect(JSON.parse(inspected.stdout).manifest.artifactType).toBe(
        'application/vnd.okfpm.bundle.v1'
      );

      const target = join(fixture.root, 'pulled');
      await BundledCli.exec('pull', reference, target, '--plain-http');
      for (const [path, content] of Object.entries(BundleFixture.VALID)) {
        expect(await readFile(join(target, path), 'utf8')).toBe(content);
      }
    });

    it('publishes the same digest twice', async () => {
      fixture = await BundleFixture.create();
      const reference = `${registry}/okfpm-test/runbooks:same`;
      const first = await BundledCli.exec(
        'push',
        fixture.bundleDirectory,
        reference,
        '--plain-http'
      );
      const second = await BundledCli.exec(
        'push',
        fixture.bundleDirectory,
        reference,
        '--plain-http'
      );
      expect(second.stdout).toBe(first.stdout);
    });

    it('installs a bundle in a project and detects local changes', async () => {
      fixture = await BundleFixture.create();
      const repository = `${registry}/okfpm-test/consumer`;
      const project = join(fixture.root, 'project');
      await BundledCli.exec(
        'push',
        fixture.bundleDirectory,
        `${repository}:1.0.0`,
        '--plain-http'
      );
      await BundledCli.exec(
        'push',
        fixture.bundleDirectory,
        `${repository}:1.1.0`,
        '--plain-http'
      );

      const added = await BundledCli.exec(
        'add',
        `${repository}:~1.0`,
        '-n',
        'kb',
        '-C',
        project,
        '--plain-http'
      );
      expect(added.stdout.trim()).toBe('+ kb@1.0.0');
      const outdated = await BundledCli.exec(
        'outdated',
        '-C',
        project,
        '--json',
        '--plain-http'
      );
      expect(JSON.parse(outdated.stdout)).toEqual({
        schemaVersion: 1,
        bundles: [
          {
            name: 'kb',
            requirement: `${repository}:~1.0`,
            current: '1.0.0',
            wanted: '1.0.0',
            latest: '1.1.0',
            updateAvailable: false,
          },
        ],
      });
      const verified = await BundledCli.exec(
        'verify',
        '-C',
        project,
        '--plain-http'
      );
      expect(verified.stdout.trim()).toBe('Every installed bundle is intact.');

      const index = join(project, '.okf', 'kb', 'index.md');
      await chmod(index, 0o644);
      await writeFile(index, 'tampered');
      await expect(
        BundledCli.exec('verify', '-C', project, '--plain-http')
      ).rejects.toMatchObject({
        stderr: expect.stringContaining('modified: index.md'),
      });
      await BundledCli.exec(
        'install',
        '-C',
        project,
        '--frozen-lockfile',
        '--force',
        '--plain-http'
      );
      expect(await readFile(index, 'utf8')).toBe(
        BundleFixture.VALID['index.md']
      );
    });
  }
);
