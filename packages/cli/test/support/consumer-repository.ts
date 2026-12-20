import { execFile } from 'node:child_process';
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { TestContext } from 'vitest';
import { PackedCli } from './packed-cli.js';

/**
 * The result of a command run in a consumer repository.
 */
export interface CommandResult {
  /**
   * The exit code.
   */
  readonly exitCode: number;

  /**
   * The standard output.
   */
  readonly stdout: string;

  /**
   * The standard error.
   */
  readonly stderr: string;
}

/**
 * A throwaway git repository in the system temporary directory that installs the okfpm release
 * tarball with npm, the way a consumer does, and runs the installed executable.
 *
 * The repository lives in `<temporary directory>/repository`, next to a `state` directory that
 * holds the npm and okfpm caches and the Docker configuration, so nothing but the consumer files
 * shows up in git. `node_modules` is excluded through `.git/info/exclude`, leaving `.gitignore`
 * to okfpm and the test.
 *
 * The repository is removed when its test finishes. When the test fails, it is first copied,
 * without `node_modules`, to `test-reports/e2e/<test name>/` together with its `git status`.
 * With `OKFPM_E2E_KEEP=1` it is left in place and its path is printed.
 */
export class ConsumerRepository {
  /**
   * Environment variable that keeps the repositories after the tests.
   */
  public static readonly KEEP_VARIABLE = 'OKFPM_E2E_KEEP';

  /**
   * Directory where the repositories of failing tests are copied.
   */
  public static readonly PRESERVED_DIRECTORY = resolve(
    PackedCli.PACKAGE_DIRECTORY,
    'test-reports',
    'e2e'
  );

  /**
   * Creates a repository with okfpm installed from a tarball and everything committed.
   *
   * @param context the context of the running test
   * @param cli the packed okfpm package
   * @param files files to commit before installing okfpm, relative to the repository root
   */
  public static async create(
    context: TestContext,
    cli: PackedCli,
    files: Readonly<Record<string, string>> = {}
  ): Promise<ConsumerRepository> {
    const directory = await mkdtemp(join(tmpdir(), 'okfpm-e2e-'));
    const repository = new ConsumerRepository(directory, context.task.name);
    context.onTestFinished(async ({ task }) => {
      if (task.result?.state === 'fail') {
        await repository.preserve();
      }
      await repository.dispose();
    });
    await mkdir(repository.root, { recursive: true });
    await repository.git('init', '--quiet', '--initial-branch=main');
    await repository.write(join('.git', 'info', 'exclude'), '/node_modules/\n');
    await repository.write(
      'package.json',
      `${JSON.stringify({ name: 'consumer', private: true }, undefined, 2)}\n`
    );
    for (const [path, content] of Object.entries(files)) {
      await repository.write(path, content);
    }
    const installed = await repository.run('npm', [
      'install',
      '--no-audit',
      '--no-fund',
      '--offline',
      '--no-package-lock',
      cli.tarball,
    ]);
    if (installed.exitCode !== 0) {
      throw new Error(`npm install failed: ${installed.stderr}`);
    }
    await repository.commit('initial commit');
    return repository;
  }

  private static readonly execFileAsync = promisify(execFile);

  /**
   * The root directory of the repository.
   */
  public readonly root: string;

  private readonly state: string;

  private constructor(
    private readonly directory: string,
    private readonly testName: string
  ) {
    this.root = join(directory, 'repository');
    this.state = join(directory, 'state');
  }

  /**
   * Runs the installed `okfpm` executable.
   *
   * @param args the command line arguments
   */
  public okfpm(...args: string[]): Promise<CommandResult> {
    return this.run(join(this.root, 'node_modules', '.bin', 'okfpm'), args);
  }

  /**
   * Runs a Node.js module script in the repository.
   *
   * @param source the source of the module
   */
  public node(source: string): Promise<CommandResult> {
    return this.run(process.execPath, [
      '--input-type=module',
      '--eval',
      source,
    ]);
  }

  /**
   * Runs git in the repository.
   *
   * @param args the git arguments
   */
  public async git(...args: string[]): Promise<string> {
    const result = await this.run('git', args);
    if (result.exitCode !== 0) {
      throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
    }
    return result.stdout;
  }

  /**
   * Stages every file and commits.
   *
   * @param message the commit message
   */
  public async commit(message: string): Promise<void> {
    await this.git('add', '--all');
    await this.git('commit', '--quiet', '--allow-empty', '--message', message);
  }

  /**
   * The paths git reports as changed or untracked, one directory entry per untracked file.
   */
  public async changedPaths(): Promise<string[]> {
    const status = await this.git(
      'status',
      '--porcelain',
      '--untracked-files=all'
    );
    return status
      .split('\n')
      .filter((line) => line.length > 0)
      .map((line) => line.slice(3))
      .sort();
  }

  /**
   * Whether git ignores a path.
   *
   * @param path the path, relative to the repository root
   */
  public async isIgnored(path: string): Promise<boolean> {
    return (
      (await this.run('git', ['check-ignore', '--quiet', '--no-index', path]))
        .exitCode === 0
    );
  }

  /**
   * Reads a file of the repository.
   *
   * @param path the path, relative to the repository root
   */
  public read(path: string): Promise<string> {
    return readFile(join(this.root, path), 'utf8');
  }

  /**
   * Writes a file of the repository, creating its directory.
   *
   * @param path the path, relative to the repository root
   * @param content the content
   */
  public async write(path: string, content: string): Promise<void> {
    const target = join(this.root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }

  /**
   * Lists the packages installed in `node_modules`.
   */
  public async installedPackages(): Promise<string[]> {
    const entries = await readdir(join(this.root, 'node_modules'));
    return entries.filter((entry) => !entry.startsWith('.')).sort();
  }

  private get environment(): NodeJS.ProcessEnv {
    return {
      ...process.env,
      GIT_AUTHOR_NAME: 'okfpm e2e',
      GIT_AUTHOR_EMAIL: 'e2e@okfpm.invalid',
      GIT_COMMITTER_NAME: 'okfpm e2e',
      GIT_COMMITTER_EMAIL: 'e2e@okfpm.invalid',
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      LC_ALL: 'C',
      DOCKER_CONFIG: join(this.state, 'docker'),
      OKFPM_CACHE_DIR: join(this.state, 'okfpm-cache'),
      npm_config_cache: join(this.state, 'npm-cache'),
    };
  }

  private async run(
    command: string,
    args: readonly string[]
  ): Promise<CommandResult> {
    try {
      const { stdout, stderr } = await ConsumerRepository.execFileAsync(
        command,
        args,
        {
          cwd: this.root,
          env: this.environment,
        }
      );
      return { exitCode: 0, stdout, stderr };
    } catch (error) {
      const failure = error as {
        code?: number;
        stdout?: string;
        stderr?: string;
      };
      return {
        exitCode: typeof failure.code === 'number' ? failure.code : 1,
        stdout: failure.stdout ?? '',
        stderr: failure.stderr ?? String(error),
      };
    }
  }

  private async preserve(): Promise<void> {
    const target = join(
      ConsumerRepository.PRESERVED_DIRECTORY,
      this.testName.replace(/[^a-zA-Z0-9-]+/g, '-')
    );
    await rm(target, { recursive: true, force: true });
    const excluded = join(this.root, 'node_modules');
    await cp(this.root, target, {
      recursive: true,
      filter: (source) =>
        source !== excluded && !source.startsWith(`${excluded}/`),
    });
    await writeFile(
      join(target, 'git-status.txt'),
      await this.git('status', '--untracked-files=all')
    );
  }

  private async dispose(): Promise<void> {
    if (process.env[ConsumerRepository.KEEP_VARIABLE] === '1') {
      console.info(
        `Kept the consumer repository of "${this.testName}" in ${this.root}`
      );
      return;
    }
    await rm(this.directory, { recursive: true, force: true });
  }
}
