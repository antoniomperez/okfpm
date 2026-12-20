import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Application } from '../../src/cli/application.js';
import { BundleFixture } from '../support/bundle-fixture.js';
import { FakeRegistry } from '../support/fake-registry.js';
import { MemoryOutput } from '../support/memory-output.js';

class CliHarness {
  public readonly output = new MemoryOutput();
  public readonly registry = new FakeRegistry();

  public run(...args: string[]): Promise<number> {
    return Application.create({
      output: this.output,
      environment: {},
      fetchFunction: this.registry.fetch,
    }).run(['node', 'okfpm', ...args]);
  }
}

describe('okfpm command line', () => {
  let fixture: BundleFixture;

  afterEach(async () => fixture?.dispose());

  it('validates a bundle', async () => {
    fixture = await BundleFixture.create();
    const cli = new CliHarness();
    expect(await cli.run('validate', fixture.bundleDirectory)).toBe(0);
    expect(cli.output.infos).toEqual(['The bundle is valid: 1 concept(s).']);
  });

  it('warns by default and fails in strict mode', async () => {
    fixture = await BundleFixture.create({
      'index.md': '# Index\n\n[gone](missing.md)\n',
      'c.md': '---\ntype: c\n---\n',
    });
    const cli = new CliHarness();
    expect(
      await cli.run(
        'pack',
        fixture.bundleDirectory,
        '-o',
        join(fixture.root, 'out.tgz')
      )
    ).toBe(0);
    expect(cli.output.warnings).toHaveLength(1);
    expect(
      await cli.run(
        'pack',
        fixture.bundleDirectory,
        '--strict',
        '-o',
        join(fixture.root, 'strict.tgz')
      )
    ).toBe(1);
    expect(cli.output.errors.at(-1)).toMatch(/1 validation problem/);
    expect(existsSync(join(fixture.root, 'strict.tgz'))).toBe(false);
  });

  it('packs a bundle into an archive', async () => {
    fixture = await BundleFixture.create();
    const cli = new CliHarness();
    const target = join(fixture.root, 'runbooks.okf.tgz');
    expect(await cli.run('pack', fixture.bundleDirectory, '-o', target)).toBe(
      0
    );
    expect((await readFile(target)).subarray(0, 2)).toEqual(
      Buffer.from([0x1f, 0x8b])
    );
    expect(cli.output.infos[0]).toMatch(/sha256:[a-f0-9]{64} \(4 files/);
  });

  it('pushes with the repository from index.md and pulls the same files back', async () => {
    fixture = await BundleFixture.create();
    const cli = new CliHarness();
    expect(
      await cli.run('push', fixture.bundleDirectory, '--tag', '1.2.0')
    ).toBe(0);
    expect(cli.output.infos[0]).toMatch(
      /^Pushed registry\.example\.com\/acme\/runbooks:1\.2\.0@sha256:/
    );
    const target = join(fixture.root, 'pulled');
    expect(
      await cli.run('pull', `${FakeRegistry.HOST}/acme/runbooks:1.2.0`, target)
    ).toBe(0);
    expect(await readFile(join(target, 'ops/restart.md'), 'utf8')).toBe(
      BundleFixture.VALID['ops/restart.md']
    );
    expect(
      await cli.run('inspect', `${FakeRegistry.HOST}/acme/runbooks:1.2.0`)
    ).toBe(0);
    expect(cli.output.infos).toContain(
      'org.opencontainers.image.title: Runbooks'
    );
  });

  it('requires a tag to push', async () => {
    fixture = await BundleFixture.create();
    const cli = new CliHarness();
    expect(await cli.run('push', fixture.bundleDirectory)).toBe(1);
    expect(cli.output.errors[0]).toMatch(/has no tag/);
  });

  it('prints its version', async () => {
    const cli = new CliHarness();
    expect(await cli.run('--version')).toBe(0);
  });
});

describe('okfpm project commands', () => {
  let fixture: BundleFixture;

  afterEach(async () => fixture?.dispose());

  it('add, verify, update and remove bundles of a project', async () => {
    fixture = await BundleFixture.create();
    const output = new MemoryOutput();
    const registry = new FakeRegistry();
    const project = join(fixture.root, 'project');
    const run = (...args: string[]): Promise<number> =>
      Application.create({
        output,
        environment: { OKFPM_CACHE_DIR: join(fixture.root, 'cache') },
        fetchFunction: registry.fetch,
      }).run(['node', 'okfpm', ...args]);
    const reference = `${FakeRegistry.HOST}/acme/runbooks`;

    expect(
      await run('push', fixture.bundleDirectory, `${reference}:1.0.0`)
    ).toBe(0);
    expect(await run('init', '-C', project, '--agents-file', 'AGENTS.md')).toBe(
      0
    );
    expect(await run('add', `${reference}:^1`, '-C', project)).toBe(0);
    expect(output.infos.at(-1)).toBe('+ runbooks@1.0.0');
    expect(await readFile(join(project, 'AGENTS.md'), 'utf8')).toContain(
      '.okf/index.md'
    );
    expect(existsSync(join(project, 'CLAUDE.md'))).toBe(false);

    expect(await run('verify', '-C', project)).toBe(0);
    expect(output.infos.at(-1)).toBe('Every installed bundle is intact.');

    await fixture.write('guide.md', '---\ntype: guide\n---\nA new guide.\n');
    expect(
      await run('push', fixture.bundleDirectory, `${reference}:1.1.0`)
    ).toBe(0);
    expect(await run('install', '-C', project, '--frozen-lockfile')).toBe(0);
    expect(output.infos.at(-1)).toBe('Up to date (1 bundle(s)).');
    expect(await run('list', '-C', project)).toBe(0);
    expect(output.infos.at(-1)).toBe('runbooks@1.0.0 - Runbooks');
    expect(await run('ls', '-C', project, '--json')).toBe(0);
    expect(output.values.at(-1)).toMatchObject({
      schemaVersion: 1,
      bundles: [{ name: 'runbooks', state: 'intact', tag: '1.0.0' }],
    });
    expect(await run('outdated', '-C', project)).toBe(0);
    expect(output.infos.at(-1)).toBe('runbooks: 1.0.0 -> 1.1.0');
    expect(await run('outdated', '-C', project, '--json')).toBe(0);
    expect(output.values.at(-1)).toEqual({
      schemaVersion: 1,
      bundles: [
        {
          name: 'runbooks',
          requirement: `${reference}:^1`,
          current: '1.0.0',
          wanted: '1.1.0',
          latest: '1.1.0',
          updateAvailable: true,
        },
      ],
    });
    expect(await run('update', 'runbooks', '-C', project)).toBe(0);
    expect(output.infos.at(-1)).toBe('+ runbooks@1.1.0');
    expect(await run('outdated', '-C', project)).toBe(0);
    expect(output.infos.at(-1)).toBe(
      'Every bundle is up to date (1 bundle(s)).'
    );

    expect(await run('remove', 'runbooks', '-C', project)).toBe(0);
    expect(output.infos.at(-1)).toBe('- runbooks');
    expect(await run('verify', '-C', project, '--json')).toBe(0);
    expect(output.values.at(-1)).toEqual({
      schemaVersion: 1,
      valid: true,
      problems: [],
    });
    expect(await run('install', '-C', project, '--json')).toBe(0);
    expect(output.values.at(-1)).toEqual({
      schemaVersion: 1,
      installed: [],
      unchanged: [],
      removed: [],
    });
  });

  it('fails verification when a bundle is missing', async () => {
    fixture = await BundleFixture.create();
    const output = new MemoryOutput();
    const registry = new FakeRegistry();
    const project = join(fixture.root, 'project');
    const run = (...args: string[]): Promise<number> =>
      Application.create({
        output,
        environment: { OKFPM_CACHE_DIR: join(fixture.root, 'cache') },
        fetchFunction: registry.fetch,
      }).run(['node', 'okfpm', ...args]);

    expect(
      await run(
        'push',
        fixture.bundleDirectory,
        `${FakeRegistry.HOST}/acme/runbooks:1.0.0`
      )
    ).toBe(0);
    expect(
      await run(
        'add',
        `${FakeRegistry.HOST}/acme/runbooks:1.0.0`,
        '-n',
        'kb',
        '-C',
        project
      )
    ).toBe(0);
    await rm(join(project, '.okf', 'kb'), { recursive: true, force: true });
    expect(await run('verify', '-C', project)).toBe(1);
    expect(output.errors).toEqual([
      '.okf/kb is not installed: run "okfpm install"',
      '1 bundle(s) failed verification.',
    ]);
  });
});
