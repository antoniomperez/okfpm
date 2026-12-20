import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { Bundle } from './bundle.js';
import { TarEntry } from '../archive/tar-entry.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * Reads an OKF bundle from a directory.
 *
 * Following the OKF specification, files and directories whose name starts with a dot are
 * excluded and symbolic links that resolve outside the bundle root are not followed.
 * Symbolic links inside the root are read as the regular files they point to.
 */
export class BundleReader {
  /**
   * Reads every file of the bundle rooted at a directory.
   *
   * @param directory the bundle root
   */
  public async read(directory: string): Promise<Bundle> {
    const root = await this.resolveRoot(directory);
    const entries: TarEntry[] = [];
    await this.walk(root, root, entries);
    return new Bundle(entries);
  }

  private async resolveRoot(directory: string): Promise<string> {
    try {
      const root = await realpath(directory);
      if (!(await stat(root)).isDirectory()) {
        throw new OkfpmError(`${directory} is not a directory.`);
      }
      return root;
    } catch (error) {
      if (error instanceof OkfpmError) {
        throw error;
      }
      throw new OkfpmError(`The bundle directory ${directory} does not exist.`);
    }
  }

  private async walk(
    root: string,
    directory: string,
    entries: TarEntry[]
  ): Promise<void> {
    const names = (await readdir(directory)).sort();
    for (const name of names) {
      if (name.startsWith('.')) {
        continue;
      }
      const path = join(directory, name);
      const target = await this.resolveInsideRoot(root, path);
      if (!target) {
        continue;
      }
      const info = await stat(target);
      if (info.isDirectory()) {
        await this.walk(root, path, entries);
      } else if (info.isFile()) {
        entries.push({
          path: relative(root, path).split(sep).join('/'),
          content: await readFile(target),
        });
      }
    }
  }

  private async resolveInsideRoot(
    root: string,
    path: string
  ): Promise<string | undefined> {
    if (!(await lstat(path)).isSymbolicLink()) {
      return path;
    }
    try {
      const target = await realpath(path);
      const fromRoot = relative(root, target);
      return fromRoot.startsWith('..') || fromRoot === '' ? undefined : target;
    } catch {
      return undefined;
    }
  }
}
