import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/**
 * A published release of the project.
 */
export interface Release {
  /**
   * The tag of the release, such as `v1.3.0`.
   */
  readonly tag: string;

  /**
   * The day the release was tagged, as `YYYY-MM-DD`.
   */
  readonly date: string;
}

/**
 * Where the releases of the project come from.
 */
export interface ReleaseSource {
  /**
   * Returns every release, in any order.
   */
  releases(): Promise<Release[]>;
}

/**
 * Reads the releases from the `v<major>.<minor>.<patch>` tags of a git repository.
 *
 * A checkout without tags, such as a shallow clone, has no releases.
 */
export class GitTagReleaseSource implements ReleaseSource {
  private static readonly RELEASE_TAG = /^v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

  private readonly run = promisify(execFile);

  /**
   * @param directory a directory of the git repository
   */
  public constructor(private readonly directory: string) {}

  /**
   * {@inheritDoc ReleaseSource.releases}
   */
  public async releases(): Promise<Release[]> {
    const { stdout } = await this.run(
      'git',
      [
        'for-each-ref',
        '--format=%(refname:short) %(creatordate:short)',
        'refs/tags/v*',
      ],
      { cwd: this.directory }
    );
    return stdout
      .split('\n')
      .map((line) => line.trim().split(' '))
      .filter(
        ([tag, date]) =>
          date !== undefined && GitTagReleaseSource.RELEASE_TAG.test(tag)
      )
      .map(([tag, date]) => ({ tag, date }));
  }
}
