import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/**
 * A temporary directory that can hold okfpm projects.
 */
export class OkfDirectory {
  /**
   * Creates an empty temporary directory.
   */
  public static async create(): Promise<OkfDirectory> {
    return new OkfDirectory(
      await realpath(await mkdtemp(join(tmpdir(), 'okfpm-hooks-')))
    );
  }

  private constructor(public readonly root: string) {}

  /**
   * Makes a directory an okfpm project by writing its `.okf/okfpm.yaml`.
   *
   * @param path the project directory, relative to the root
   * @returns the absolute project directory
   */
  public async project(path = '.'): Promise<string> {
    const directory = join(this.root, path);
    await this.write(join(path, '.okf', 'okfpm.yaml'), 'bundles: {}\n');
    return directory;
  }

  /**
   * Writes a file, creating its directory.
   *
   * @param path the path, relative to the root
   * @param content the content
   */
  public async write(path: string, content: string): Promise<void> {
    const target = join(this.root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }

  /**
   * Removes the directory.
   */
  public async dispose(): Promise<void> {
    await rm(this.root, { recursive: true, force: true });
  }
}
