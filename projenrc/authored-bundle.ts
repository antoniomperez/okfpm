import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { parse } from 'yaml';

/**
 * An OKF bundle written in the repository, below the directory that holds every such bundle.
 */
export class AuthoredBundle {
  /**
   * Key of the root `index.md` with the OCI repository the bundle is published to.
   */
  public static readonly REPOSITORY_KEY = 'x-okfpm-repository';

  /**
   * Finds every bundle of a directory: each subdirectory with an `index.md`, sorted by name.
   *
   * @param root the root directory of the repository
   * @param directory the directory of the bundles, relative to the root
   */
  public static discover(root: string, directory: string): AuthoredBundle[] {
    const absolute = join(root, directory);
    if (!existsSync(absolute)) {
      return [];
    }
    return readdirSync(absolute, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() &&
          !entry.name.startsWith('.') &&
          existsSync(join(absolute, entry.name, 'index.md'))
      )
      .map((entry) => entry.name)
      .sort()
      .map(
        (name) =>
          new AuthoredBundle(
            posix.join(directory, name),
            AuthoredBundle.repositoryOf(
              readFileSync(join(absolute, name, 'index.md'), 'utf8')
            )
          )
      );
  }

  private static repositoryOf(index: string): string | undefined {
    const lines = index.split(/\r?\n/);
    if (lines[0] !== '---') {
      return undefined;
    }
    const end = lines.indexOf('---', 1);
    if (end === -1) {
      return undefined;
    }
    const frontmatter: unknown = parse(lines.slice(1, end).join('\n'));
    if (typeof frontmatter !== 'object' || frontmatter === null) {
      return undefined;
    }
    const repository = (frontmatter as Record<string, unknown>)[
      AuthoredBundle.REPOSITORY_KEY
    ];
    return typeof repository === 'string' && repository.trim() !== ''
      ? repository.trim()
      : undefined;
  }

  /**
   * @param directory the directory of the bundle, relative to the root of the repository
   * @param repository the OCI repository the bundle is published to, if it is published
   */
  public constructor(
    public readonly directory: string,
    public readonly repository?: string
  ) {}

  /**
   * Whether every release publishes the bundle: it names its OCI repository.
   */
  public get published(): boolean {
    return this.repository !== undefined;
  }
}
