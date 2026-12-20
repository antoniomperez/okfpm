import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, symlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProcessOkfpmCli } from '../src/okfpm-cli.js';
import { OkfDirectory } from './support/okf-directory.js';

class HooksBundle {
  public static readonly PATH = resolve(
    import.meta.dirname,
    '..',
    'assets',
    'main',
    'okfpm-hooks.mjs'
  );

  public static readonly CLI_PACKAGE = dirname(
    createRequire(import.meta.url).resolve('okfpm/package.json')
  );

  public static get isBuilt(): boolean {
    return (
      existsSync(HooksBundle.PATH) &&
      existsSync(join(HooksBundle.CLI_PACKAGE, 'assets', 'bin', 'okfpm.mjs'))
    );
  }

  public constructor(
    private readonly pluginRoot: string,
    private readonly projectDirectory: string
  ) {}

  public run(
    event: string,
    input: Record<string, unknown>
  ): Promise<{ exitCode: number; output?: Record<string, unknown> }> {
    return new Promise((done) => {
      const child = execFile(
        process.execPath,
        [HooksBundle.PATH, event],
        {
          env: {
            PATH: process.env.PATH,
            CLAUDE_PLUGIN_ROOT: this.pluginRoot,
            CLAUDE_PROJECT_DIR: this.projectDirectory,
            DOCKER_CONFIG: join(this.pluginRoot, 'docker'),
            OKFPM_CACHE_DIR: join(this.pluginRoot, 'cache'),
          },
        },
        (error, stdout) => {
          const code = (error as { code?: unknown } | null)?.code;
          done({
            exitCode: error ? (typeof code === 'number' ? code : 1) : 0,
            output: stdout.trim() === '' ? undefined : JSON.parse(stdout),
          });
        }
      );
      child.stdin?.end(
        JSON.stringify({ cwd: this.projectDirectory, ...input })
      );
    });
  }
}

describe.skipIf(!HooksBundle.isBuilt)(
  'okfpm-hooks.mjs with the okfpm CLI',
  () => {
    const digest = (character: string): string =>
      `sha256:${character.repeat(64)}`;
    let directory: OkfDirectory;
    let project: string;
    let hooks: HooksBundle;

    beforeEach(async () => {
      directory = await OkfDirectory.create();
      project = await directory.project('repository');
      const pluginRoot = join(directory.root, 'plugin');
      await mkdir(join(pluginRoot, 'node_modules'), { recursive: true });
      await symlink(
        HooksBundle.CLI_PACKAGE,
        join(pluginRoot, 'node_modules', 'okfpm')
      );
      expect(
        ProcessOkfpmCli.fromEnvironment({ CLAUDE_PLUGIN_ROOT: pluginRoot })
          .available
      ).toBe(true);
      hooks = new HooksBundle(pluginRoot, project);
    });

    afterEach(async () => directory.dispose());

    it('denies editing an installed bundle', async () => {
      const result = await hooks.run('pre-tool-use', {
        tool_name: 'Edit',
        tool_input: { file_path: join(project, '.okf', 'kb', 'guide.md') },
      });
      expect(result.exitCode).toBe(0);
      expect(result.output).toMatchObject({
        hookSpecificOutput: { permissionDecision: 'deny' },
      });
    });

    it('starts and stops silently in a project without bundles', async () => {
      expect(await hooks.run('session-start', {})).toEqual({ exitCode: 0 });
      expect(await hooks.run('stop', {})).toEqual({ exitCode: 0 });
    });

    it('blocks stopping when a locked bundle is missing and reports a failed install', async () => {
      const reference = 'registry.invalid/acme/kb';
      await directory.write(
        'repository/.okf/okfpm.yaml',
        `bundles:\n  kb: ${reference}:1.0.0\n`
      );
      await directory.write(
        'repository/.okf/okfpm.lock',
        [
          'lockfileVersion: 1',
          'bundles:',
          '  kb:',
          `    requirement: ${reference}:1.0.0`,
          `    reference: ${reference}:1.0.0@${digest('a')}`,
          `    archive: ${digest('b')}`,
          `    content: ${digest('c')}`,
          '',
        ].join('\n')
      );

      const stop = await hooks.run('stop', {});
      expect(stop.output).toMatchObject({ decision: 'block' });
      expect(String(stop.output?.reason)).toContain(
        '- .okf/kb is not installed: run "okfpm install"'
      );

      const session = await hooks.run('session-start', {});
      expect(JSON.stringify(session.output)).toContain(
        'okfpm could not install the OKF bundles of this repository'
      );
    });
  }
);
