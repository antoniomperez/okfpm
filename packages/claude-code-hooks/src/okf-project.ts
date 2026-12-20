import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve, sep } from 'node:path';

/**
 * A repository, or a directory of one, that okfpm manages: it has an `.okf/okfpm.yaml`.
 */
export class OkfProject {
  /**
   * Name of the directory okfpm installs bundles into.
   */
  public static readonly DIRECTORY = '.okf';

  /**
   * Name of the okfpm manifest inside {@link OkfProject.DIRECTORY}.
   */
  public static readonly MANIFEST = 'okfpm.yaml';

  /**
   * Returns the project rooted at a directory, if okfpm manages it.
   *
   * @param directory the candidate project root
   */
  public static at(directory: string | undefined): OkfProject | undefined {
    if (!directory) {
      return undefined;
    }
    const root = resolve(directory);
    return existsSync(join(root, OkfProject.DIRECTORY, OkfProject.MANIFEST))
      ? new OkfProject(root)
      : undefined;
  }

  /**
   * Returns the installed bundle a file belongs to, if any: the file must sit below
   * `.okf/<bundle>/` of a directory okfpm manages.
   *
   * @param file the file, absolute or relative to `cwd`
   * @param cwd the directory relative paths start from
   */
  public static managedBundleOf(
    file: string,
    cwd: string
  ): { project: OkfProject; bundle: string } | undefined {
    const absolute = isAbsolute(file) ? resolve(file) : resolve(cwd, file);
    const segments = absolute.split(sep);
    for (let index = segments.length - 3; index >= 0; index--) {
      if (segments[index] !== OkfProject.DIRECTORY) {
        continue;
      }
      const project = OkfProject.at(segments.slice(0, index).join(sep) || sep);
      if (project) {
        return { project, bundle: segments[index + 1] };
      }
    }
    return undefined;
  }

  private constructor(public readonly root: string) {}

  /**
   * The `.okf` directory of the project.
   */
  public get directory(): string {
    return join(this.root, OkfProject.DIRECTORY);
  }
}
