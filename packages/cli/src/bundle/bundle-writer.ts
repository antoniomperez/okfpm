import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { Bundle } from './bundle.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * Options for {@link BundleWriter.write}.
 */
export interface BundleWriteOptions {
  /**
   * Replace the content of a directory that is not empty.
   *
   * @default false
   */
  readonly force?: boolean;

  /**
   * Make the written files read-only.
   *
   * @default false
   */
  readonly readOnly?: boolean;
}

/**
 * Writes the files of a bundle to a directory.
 *
 * Every path is checked to stay inside the target directory, so a crafted archive cannot
 * write anywhere else.
 */
export class BundleWriter {
  private static readonly WRITABLE_MODE = 0o644;
  private static readonly READ_ONLY_MODE = 0o444;

  /**
   * Writes a bundle to a directory.
   *
   * @param bundle the bundle to write
   * @param directory the target directory
   * @param options the write options
   */
  public async write(
    bundle: Bundle,
    directory: string,
    options: BundleWriteOptions = {}
  ): Promise<void> {
    const root = resolve(directory);
    await this.prepare(root, options.force ?? false);
    const mode = options.readOnly
      ? BundleWriter.READ_ONLY_MODE
      : BundleWriter.WRITABLE_MODE;
    for (const entry of bundle.entries) {
      const target = this.target(root, entry.path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, entry.content, { mode });
    }
  }

  private async prepare(root: string, force: boolean): Promise<void> {
    const existing = await readdir(root).catch(() => undefined);
    if (existing && existing.length > 0) {
      if (!force) {
        throw new OkfpmError(
          `${root} is not empty: use --force to replace its content.`
        );
      }
      await rm(root, { recursive: true, force: true });
    }
    await mkdir(root, { recursive: true });
  }

  private target(root: string, path: string): string {
    if (
      isAbsolute(path) ||
      path.split('/').some((part) => part === '..' || part === '')
    ) {
      throw new OkfpmError(`The bundle contains an unsafe path: "${path}".`);
    }
    const target = join(root, path);
    const fromRoot = relative(root, target);
    if (fromRoot.startsWith('..') || isAbsolute(fromRoot)) {
      throw new OkfpmError(`The bundle contains an unsafe path: "${path}".`);
    }
    return target;
  }
}
