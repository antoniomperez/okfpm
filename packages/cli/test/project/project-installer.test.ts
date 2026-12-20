import { chmod, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProjectLock } from '../../src/project/project-lock.js';
import { FakeRegistry } from '../support/fake-registry.js';
import { ProjectScenario } from '../support/project-scenario.js';

describe('ProjectInstaller', () => {
  const repository = `${FakeRegistry.HOST}/acme/runbooks`;
  let scenario: ProjectScenario;

  beforeEach(async () => {
    scenario = await ProjectScenario.create();
    await scenario.publish(
      'acme/runbooks',
      '1.0.0',
      ProjectScenario.bundleFiles('Runbooks', 'v1')
    );
    await scenario.publish(
      'acme/runbooks',
      '1.1.0',
      ProjectScenario.bundleFiles('Runbooks', 'v1.1')
    );
    await scenario.publish(
      'acme/runbooks',
      '2.0.0',
      ProjectScenario.bundleFiles('Runbooks', 'v2')
    );
  });

  afterEach(async () => scenario.dispose());

  it('initializes the project files', async () => {
    await scenario.installer().init();
    const { layout } = scenario;
    expect(await readFile(layout.manifestPath, 'utf8')).toBe(
      'bundles: {}\nagentsFiles:\n  - AGENTS.md\n  - CLAUDE.md\n'
    );
    expect(await readFile(layout.gitignorePath, 'utf8')).toContain(
      '!/okfpm.lock\n'
    );
    await expect(readFile(layout.resolve('.gitignore'))).rejects.toThrow();
    expect(await readFile(layout.resolve('CLAUDE.md'), 'utf8')).toContain(
      'Never edit files under `.okf/<bundle>/`'
    );
    expect(await readFile(layout.indexPath, 'utf8')).toContain(
      'No bundles are installed yet'
    );
    expect(await readFile(layout.lockPath, 'utf8')).toBe(
      'lockfileVersion: 1\nbundles: {}\n'
    );
  });

  it('declares the bundles the project writes and gives it the rules to write them', async () => {
    const { layout } = scenario;
    await mkdir(layout.resolve('.'), { recursive: true });
    await writeFile(layout.resolve('AGENTS.md'), '# Team rules\n');
    await scenario.installer().init(['AGENTS.md'], ['wiki']);
    expect(await readFile(layout.resolve('wiki/index.md'), 'utf8')).toBe(
      '---\nokf_version: "0.3"\ntitle: "Wiki"\ndescription: "OKF knowledge written in wiki/."\n---\n# Wiki\n'
    );
    expect(await readFile(layout.manifestPath, 'utf8')).toBe(
      'bundles: {}\nauthored:\n  - wiki\nagentsFiles:\n  - AGENTS.md\n'
    );
    const instructions = await readFile(layout.resolve('AGENTS.md'), 'utf8');
    expect(instructions).toContain('### Bundles written in this project');
    expect(instructions).not.toContain('### Installed bundles');
    expect(await readFile(layout.indexPath, 'utf8')).toContain(
      '## Written in this project\n\n* [Wiki](../wiki/index.md) - OKF knowledge written in wiki/. (wiki/)'
    );
    expect(await scenario.installer().authored()).toEqual([
      {
        directory: 'wiki',
        title: 'Wiki',
        description: 'OKF knowledge written in wiki/.',
      },
    ]);

    await scenario.installer().add(`${repository}:^1.0`);
    const both = await readFile(layout.resolve('AGENTS.md'), 'utf8');
    expect(both).toContain('### Installed bundles');
    expect(both).toContain('### Bundles written in this project');
    expect(both.startsWith('# Team rules\n')).toBe(true);
  });

  it('keeps the index.md of a bundle the project already writes', async () => {
    const index =
      '---\nokf_version: "0.3"\ntitle: "Handbook"\n---\n# Handbook\n';
    await mkdir(scenario.layout.resolve('docs/handbook'), { recursive: true });
    await writeFile(scenario.layout.resolve('docs/handbook/index.md'), index);
    await scenario.installer().init(['AGENTS.md'], ['docs/handbook/']);
    expect(
      await readFile(scenario.layout.resolve('docs/handbook/index.md'), 'utf8')
    ).toBe(index);
    expect(await readFile(scenario.layout.indexPath, 'utf8')).toContain(
      '* [Handbook](../docs/handbook/index.md) (docs/handbook/)'
    );
  });

  it('writes agent instructions into a directory that does not exist yet', async () => {
    await scenario.installer().init(['docs/agents/AGENTS.md']);
    expect(
      await readFile(scenario.layout.resolve('docs/agents/AGENTS.md'), 'utf8')
    ).toContain('<!-- okfpm:begin');
  });

  it('keeps an existing agents file and only maintains its block', async () => {
    await scenario.installer().init();
    await rm(scenario.layout.resolve('AGENTS.md'));
    await writeFile(scenario.layout.resolve('CLAUDE.md'), '# My rules\n');
    await rm(scenario.layout.manifestPath);
    await scenario.installer().init();
    expect(await readFile(scenario.layout.manifestPath, 'utf8')).toContain(
      '- CLAUDE.md'
    );
    expect(
      await readFile(scenario.layout.resolve('CLAUDE.md'), 'utf8')
    ).toMatch(/^# My rules\n\n<!-- okfpm:begin/);
  });

  it('adds a bundle with the highest version in range, read-only, and locks it', async () => {
    const report = await scenario.installer().add(`${repository}:^1.0`);
    expect(report.installed).toEqual(['runbooks@1.1.0']);
    const concept = join(
      scenario.layout.bundleDirectory('runbooks'),
      'concept.md'
    );
    expect(await readFile(concept, 'utf8')).toContain('v1.1');
    expect((await stat(concept)).mode.toString(8).slice(-3)).toBe('444');
    const entry = (await ProjectLock.load(scenario.layout.lockPath)).get(
      'runbooks'
    )!;
    expect(entry.requirement).toBe(`${repository}:^1.0`);
    expect(entry.reference.tag).toBe('1.1.0');
    expect(await readFile(scenario.layout.indexPath, 'utf8')).toContain(
      `* [Runbooks](runbooks/index.md) - Runbooks knowledge (${repository}:1.1.0)`
    );
  });

  it('reinstalls exactly the locked version even when a newer one appears', async () => {
    await scenario.installer().add(`${repository}:^1.0`);
    await scenario.publish(
      'acme/runbooks',
      '1.5.0',
      ProjectScenario.bundleFiles('Runbooks', 'v1.5')
    );
    await rm(scenario.layout.bundleDirectory('runbooks'), {
      recursive: true,
      force: true,
    });
    const report = await scenario.installer().install({ frozenLockfile: true });
    expect(report.installed).toEqual(['runbooks@1.1.0']);
    expect((await scenario.installer().install()).unchanged).toEqual([
      'runbooks@1.1.0',
    ]);
  });

  it('installs from the cache without downloading the archive again', async () => {
    await scenario.installer().add(`${repository}:^1.0`);
    await rm(scenario.layout.bundleDirectory('runbooks'), {
      recursive: true,
      force: true,
    });
    const blobDownloads = (): number =>
      scenario.registry.requests.filter((request) =>
        request.startsWith('GET /v2/acme/runbooks/blobs/')
      ).length;
    const before = blobDownloads();
    await scenario.installer().install({ frozenLockfile: true });
    expect(blobDownloads()).toBe(before);
  });

  it('fails verification and refuses to overwrite local changes unless forced', async () => {
    await scenario.installer().add(`${repository}:^1.0`);
    const concept = join(
      scenario.layout.bundleDirectory('runbooks'),
      'concept.md'
    );
    await chmod(concept, 0o644);
    await writeFile(concept, 'tampered');
    await writeFile(
      join(scenario.layout.bundleDirectory('runbooks'), 'extra.md'),
      'extra'
    );

    expect(await scenario.installer().verify()).toEqual([
      {
        name: 'runbooks',
        message: `was modified locally: its source of truth is ${repository}`,
        changes: { modified: ['concept.md'], added: ['extra.md'], removed: [] },
      },
    ]);
    await expect(scenario.installer().install()).rejects.toThrow(
      /modified locally/
    );
    await scenario.installer().install({ force: true });
    expect(await scenario.installer().verify()).toEqual([]);
    expect(await readFile(concept, 'utf8')).toContain('v1.1');
  });

  it('reports bundles that are not installed or not locked', async () => {
    await scenario.installer().add(`${repository}:^1.0`);
    await rm(scenario.layout.bundleDirectory('runbooks'), {
      recursive: true,
      force: true,
    });
    expect(
      (await scenario.installer().verify()).map((problem) => problem.message)
    ).toEqual(['is not installed: run "okfpm install"']);
    await writeFile(
      scenario.layout.manifestPath,
      `bundles:\n  runbooks: ${repository}:^2.0\n`
    );
    expect(
      (await scenario.installer().verify()).map((problem) => problem.message)
    ).toContain('is not locked: run "okfpm install"');
    await expect(
      scenario.installer().install({ frozenLockfile: true })
    ).rejects.toThrow(/does not match okfpm.yaml/);
  });

  it('updates within the range and re-resolves when the requirement changes', async () => {
    await scenario.installer().add(`${repository}:^1.0`);
    await scenario.publish(
      'acme/runbooks',
      '1.2.0',
      ProjectScenario.bundleFiles('Runbooks', 'v1.2')
    );
    expect((await scenario.installer().install()).unchanged).toEqual([
      'runbooks@1.1.0',
    ]);
    expect((await scenario.installer().update()).installed).toEqual([
      'runbooks@1.2.0',
    ]);
    expect(
      (await scenario.installer().add(`${repository}:^2.0`)).installed
    ).toEqual(['runbooks@2.0.0']);
  });

  it('reports the updates a range allows and the latest version outside it', async () => {
    await scenario.installer().add(`${repository}:^1.0`);
    expect(await scenario.installer().outdated()).toEqual([
      {
        name: 'runbooks',
        requirement: `${repository}:^1.0`,
        current: '1.1.0',
        wanted: '1.1.0',
        latest: '2.0.0',
        updateAvailable: false,
      },
    ]);
    await scenario.publish(
      'acme/runbooks',
      '1.2.0',
      ProjectScenario.bundleFiles('Runbooks', 'v1.2')
    );
    expect(await scenario.installer().outdated()).toMatchObject([
      { current: '1.1.0', wanted: '1.2.0', updateAvailable: true },
    ]);
    expect(
      (await ProjectLock.load(scenario.layout.lockPath)).get('runbooks')!
        .reference.tag
    ).toBe('1.1.0');
  });

  it('reports a tag that moved to another artifact and bundles not locked yet', async () => {
    await scenario.installer().add(`${repository}:1.0.0`);
    expect(await scenario.installer().outdated()).toMatchObject([
      { current: '1.0.0', wanted: '1.0.0', updateAvailable: false },
    ]);
    await scenario.publish(
      'acme/runbooks',
      '1.0.0',
      ProjectScenario.bundleFiles('Runbooks', 'v1 republished')
    );
    expect(await scenario.installer().outdated()).toMatchObject([
      { current: '1.0.0', wanted: '1.0.0', updateAvailable: true },
    ]);
    await rm(scenario.layout.lockPath);
    expect(await scenario.installer().outdated()).toMatchObject([
      { current: undefined, wanted: '1.0.0', updateAvailable: true },
    ]);
  });

  it('lists the bundles with their locked version and state, offline', async () => {
    await scenario.installer().add(`${repository}:^1.0`);
    const [listed] = await scenario.installer().list();
    expect(listed).toMatchObject({
      name: 'runbooks',
      requirement: `${repository}:^1.0`,
      state: 'intact',
      tag: '1.1.0',
      title: 'Runbooks',
      description: 'Runbooks knowledge',
    });
    expect(listed!.reference).toBe(`${repository}:1.1.0@${listed!.digest}`);
    expect(listed!.digest).toMatch(/^sha256:[0-9a-f]{64}$/);

    const concept = join(
      scenario.layout.bundleDirectory('runbooks'),
      'concept.md'
    );
    await chmod(concept, 0o644);
    await writeFile(concept, 'tampered');
    expect((await scenario.installer().list())[0]!.state).toBe('modified');
    await rm(scenario.layout.bundleDirectory('runbooks'), {
      recursive: true,
      force: true,
    });
    expect((await scenario.installer().list())[0]!.state).toBe('missing');
    await rm(scenario.layout.lockPath);
    expect(await scenario.installer().list()).toEqual([
      {
        name: 'runbooks',
        requirement: `${repository}:^1.0`,
        state: 'not-locked',
      },
    ]);
  });

  it('removes a bundle from the manifest, the lock and the disk', async () => {
    await scenario.installer().add(`${repository}:^1.0`);
    await scenario.installer().add(`${repository}:1.0.0`, 'runbooks-legacy');
    const report = await scenario.installer().remove('runbooks-legacy');
    expect(report.removed).toEqual(['runbooks-legacy']);
    await expect(
      stat(scenario.layout.bundleDirectory('runbooks-legacy'))
    ).rejects.toThrow();
    expect(
      (await ProjectLock.load(scenario.layout.lockPath)).bundles.map(
        (entry) => entry.name
      )
    ).toEqual(['runbooks']);
    await expect(scenario.installer().remove('unknown')).rejects.toThrow(
      /not in okfpm.yaml/
    );
  });

  it('refuses to adopt a directory it did not install', async () => {
    await scenario.installer().add(`${repository}:1.0.0`);
    await rm(scenario.layout.lockPath);
    await expect(scenario.installer().install()).rejects.toThrow(
      /modified locally/
    );
  });
});
