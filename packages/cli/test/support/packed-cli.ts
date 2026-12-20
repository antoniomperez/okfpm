import { execFile } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

/**
 * The okfpm release tarball, `dist/js/<name>-<version>.tgz`, that the projen `package` task builds
 * and the release publishes to npm.
 */
export class PackedCli {
  /**
   * Root directory of the okfpm package.
   */
  public static readonly PACKAGE_DIRECTORY = resolve(
    import.meta.dirname,
    '..',
    '..'
  );

  /**
   * Loads the tarball built for the current version of the package.
   */
  public static async load(): Promise<PackedCli> {
    const manifest = JSON.parse(
      await readFile(join(PackedCli.PACKAGE_DIRECTORY, 'package.json'), 'utf8')
    ) as { name: string; version: string };
    const tarball = join(
      PackedCli.PACKAGE_DIRECTORY,
      'dist',
      'js',
      `${manifest.name}-${manifest.version}.tgz`
    );
    await access(tarball).catch(() => {
      throw new Error(
        `${tarball} does not exist: run "npx projen test:e2e", which builds it first.`
      );
    });
    const { stdout } = await PackedCli.execFileAsync('tar', ['-tzf', tarball]);
    const files = stdout
      .split('\n')
      .filter((line) => line.length > 0 && !line.endsWith('/'))
      .map((line) => line.replace(/^package\//, ''))
      .sort();
    return new PackedCli(tarball, files);
  }

  private static readonly execFileAsync = promisify(execFile);

  /**
   * @param tarball path of the tarball
   * @param files the paths the tarball contains, relative to the package root
   */
  private constructor(
    public readonly tarball: string,
    public readonly files: readonly string[]
  ) {}
}
