import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

/**
 * The okfpm package packed with `npm pack`, exactly as it would be published to npm.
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
   * Packs the package into a temporary directory.
   */
  public static async pack(): Promise<PackedCli> {
    const directory = await mkdtemp(join(tmpdir(), 'okfpm-pack-'));
    const { stdout } = await PackedCli.execFileAsync(
      'npm',
      ['pack', '--json', '--ignore-scripts', '--pack-destination', directory],
      { cwd: PackedCli.PACKAGE_DIRECTORY }
    );
    const [packed] = JSON.parse(stdout) as {
      filename: string;
      files: { path: string }[];
    }[];
    return new PackedCli(
      directory,
      join(directory, packed.filename),
      packed.files.map((file) => file.path).sort()
    );
  }

  private static readonly execFileAsync = promisify(execFile);

  /**
   * @param directory the temporary directory that holds the tarball
   * @param tarball path of the packed tarball
   * @param files the paths the tarball contains
   */
  private constructor(
    private readonly directory: string,
    public readonly tarball: string,
    public readonly files: readonly string[]
  ) {}

  /**
   * Removes the tarball.
   */
  public async dispose(): Promise<void> {
    await rm(this.directory, { recursive: true, force: true });
  }
}
