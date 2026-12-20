import { readFile, writeFile } from 'node:fs/promises';
import { parse, stringify } from 'yaml';
import { OkfpmError } from '../errors/okfpm-error.js';
import { Digest } from '../oci/digest.js';
import { OciReference } from '../oci/oci-reference.js';

/**
 * The exact artifact and content installed for one bundle.
 */
export class LockedBundle {
  /**
   * @param name the bundle name
   * @param requirement the requirement the entry was resolved from
   * @param reference the resolved reference, with its tag and manifest digest
   * @param archive the digest of the bundle layer
   * @param content the content digest of the extracted files
   * @param title the bundle title, for the generated index
   * @param description the bundle description, for the generated index
   */
  public constructor(
    public readonly name: string,
    public readonly requirement: string,
    public readonly reference: OciReference,
    public readonly archive: Digest,
    public readonly content: Digest,
    public readonly title?: string,
    public readonly description?: string
  ) {
    if (!reference.digest) {
      throw new OkfpmError(
        `The lock entry of "${name}" must be pinned to a digest.`
      );
    }
  }
}

/**
 * The resolved bundles of a project, stored in `.okf/okfpm.lock`.
 */
export class ProjectLock {
  /**
   * Version of the lock file format.
   */
  public static readonly FORMAT_VERSION = 1;

  /**
   * Reads a lock file, or returns an empty lock when it does not exist.
   *
   * @param path path of `okfpm.lock`
   */
  public static async load(path: string): Promise<ProjectLock> {
    const text = await readFile(path, 'utf8').catch(() => undefined);
    if (text === undefined) {
      return new ProjectLock();
    }
    const data = parse(text) as {
      lockfileVersion?: number;
      bundles?: Record<
        string,
        {
          requirement?: string;
          reference?: string;
          archive?: string;
          content?: string;
          title?: string;
          description?: string;
        }
      >;
    } | null;
    if (!data || data.lockfileVersion !== ProjectLock.FORMAT_VERSION) {
      throw new OkfpmError(
        `${path} is not an okfpm lock file of version ${ProjectLock.FORMAT_VERSION}.`
      );
    }
    const entries = Object.entries(data.bundles ?? {}).map(([name, entry]) => {
      if (
        !entry.requirement ||
        !entry.reference ||
        !entry.archive ||
        !entry.content
      ) {
        throw new OkfpmError(`${path}: the entry of "${name}" is incomplete.`);
      }
      return new LockedBundle(
        name,
        entry.requirement,
        OciReference.parse(entry.reference),
        Digest.parse(entry.archive),
        Digest.parse(entry.content),
        entry.title,
        entry.description
      );
    });
    return new ProjectLock(entries);
  }

  private readonly entries = new Map<string, LockedBundle>();

  /**
   * @param entries the locked bundles
   */
  public constructor(entries: readonly LockedBundle[] = []) {
    for (const entry of entries) {
      this.entries.set(entry.name, entry);
    }
  }

  /**
   * The locked bundles, sorted by name.
   */
  public get bundles(): LockedBundle[] {
    return [...this.entries.values()].sort((left, right) =>
      left.name.localeCompare(right.name)
    );
  }

  /**
   * Returns the entry of a bundle.
   *
   * @param name the bundle name
   */
  public get(name: string): LockedBundle | undefined {
    return this.entries.get(name);
  }

  /**
   * Writes the lock file.
   *
   * @param path path of `okfpm.lock`
   */
  public async save(path: string): Promise<void> {
    const bundles = Object.fromEntries(
      this.bundles.map((entry) => [
        entry.name,
        {
          requirement: entry.requirement,
          reference: entry.reference.toString(),
          archive: entry.archive.toString(),
          content: entry.content.toString(),
          ...(entry.title ? { title: entry.title } : {}),
          ...(entry.description ? { description: entry.description } : {}),
        },
      ])
    );
    await writeFile(
      path,
      stringify({ lockfileVersion: ProjectLock.FORMAT_VERSION, bundles })
    );
  }
}
