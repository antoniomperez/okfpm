import { join } from 'node:path';

/**
 * Where okfpm keeps the files of a consumer project.
 *
 * ```
 * <project>/
 *   .okf/
 *     okfpm.yaml     the bundles the project depends on
 *     okfpm.lock     the exact artifacts and content installed
 *     index.md       generated index of the installed bundles
 *     .gitignore     ignores the bundles and keeps the files above under version control
 *     <bundle>/      the read-only files of each bundle
 * ```
 */
export class OkfLayout {
  /**
   * Name of the directory that holds the installed bundles.
   */
  public static readonly DIRECTORY = '.okf';

  /**
   * Name of the manifest file.
   */
  public static readonly MANIFEST = 'okfpm.yaml';

  /**
   * Name of the lock file.
   */
  public static readonly LOCK = 'okfpm.lock';

  /**
   * Name of the generated index.
   */
  public static readonly INDEX = 'index.md';

  /**
   * Name of the ignore file okfpm keeps inside {@link OkfLayout.DIRECTORY}.
   */
  public static readonly GITIGNORE = '.gitignore';

  /**
   * @param projectRoot the root directory of the consumer project
   */
  public constructor(public readonly projectRoot: string) {}

  /**
   * The `.okf` directory.
   */
  public get directory(): string {
    return join(this.projectRoot, OkfLayout.DIRECTORY);
  }

  /**
   * Path of `okfpm.yaml`.
   */
  public get manifestPath(): string {
    return join(this.directory, OkfLayout.MANIFEST);
  }

  /**
   * Path of `okfpm.lock`.
   */
  public get lockPath(): string {
    return join(this.directory, OkfLayout.LOCK);
  }

  /**
   * Path of the generated index.
   */
  public get indexPath(): string {
    return join(this.directory, OkfLayout.INDEX);
  }

  /**
   * Path of the ignore file inside the `.okf` directory.
   */
  public get gitignorePath(): string {
    return join(this.directory, OkfLayout.GITIGNORE);
  }

  /**
   * Directory of an installed bundle.
   *
   * @param name the bundle name
   */
  public bundleDirectory(name: string): string {
    return join(this.directory, name);
  }

  /**
   * Resolves a path relative to the project root.
   *
   * @param path the relative path
   */
  public resolve(path: string): string {
    return join(this.projectRoot, path);
  }
}
