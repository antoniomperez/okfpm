import { readFile, writeFile } from 'node:fs/promises';
import { isMap, parseDocument, stringify } from 'yaml';
import { BundleRequirement } from './bundle-requirement.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * What a project consumes and writes, stored in `.okf/okfpm.yaml`: the bundles it depends on, the
 * directories of the bundles it writes itself and the agent instruction files okfpm maintains.
 */
export class ProjectManifest {
  /**
   * Reads a manifest file.
   *
   * @param path path of `okfpm.yaml`
   */
  public static async load(path: string): Promise<ProjectManifest> {
    const text = await readFile(path, 'utf8').catch(() => undefined);
    if (text === undefined) {
      throw new OkfpmError(`${path} does not exist: run "okfpm init" first.`);
    }
    const document = parseDocument(text, { uniqueKeys: true });
    if (
      document.errors.length > 0 ||
      (document.contents !== null && !isMap(document.contents))
    ) {
      throw new OkfpmError(`${path} is not a valid okfpm manifest.`);
    }
    const data = (document.toJS() ?? {}) as {
      bundles?: Record<string, unknown>;
      authored?: unknown;
      agentsFiles?: unknown;
    };
    const requirements = Object.entries(data.bundles ?? {}).map(
      ([name, specification]) => {
        if (typeof specification !== 'string') {
          throw new OkfpmError(
            `${path}: the bundle "${name}" must be a string such as registry/repository:^1.0.`
          );
        }
        return BundleRequirement.parse(name, specification);
      }
    );
    const agentsFiles = Array.isArray(data.agentsFiles)
      ? data.agentsFiles.filter(
          (file): file is string => typeof file === 'string'
        )
      : [];
    const authored = Array.isArray(data.authored)
      ? data.authored.map((directory) => {
          if (typeof directory !== 'string') {
            throw new OkfpmError(
              `${path}: every entry of "authored" must be a directory such as wiki.`
            );
          }
          return ProjectManifest.authoredDirectory(directory);
        })
      : [];
    return new ProjectManifest(requirements, agentsFiles, authored);
  }

  /**
   * Normalizes the directory of a bundle the project writes: relative to the project root, with
   * forward slashes and no trailing slash, inside the project and outside `.okf/`.
   *
   * @param directory the directory as given
   */
  public static authoredDirectory(directory: string): string {
    const normalized = directory
      .trim()
      .replaceAll('\\', '/')
      .replace(/^(\.\/)+/, '')
      .replace(/\/+$/, '');
    const segments = normalized.split('/');
    if (
      normalized === '' ||
      normalized === '.' ||
      normalized.startsWith('/') ||
      /^[A-Za-z]:/.test(normalized) ||
      segments.some((segment) => segment === '..' || segment === '') ||
      segments[0] === '.okf'
    ) {
      throw new OkfpmError(
        `"${directory}" cannot hold a bundle written in the project: use a directory inside the project and outside .okf/, such as wiki.`
      );
    }
    return normalized;
  }

  private readonly requirements = new Map<string, BundleRequirement>();

  private readonly authoredDirectories = new Set<string>();

  /**
   * @param requirements the bundles of the project
   * @param agentsFiles the agent instruction files, relative to the project root
   * @param authored the directories of the bundles the project writes, relative to the project root
   */
  public constructor(
    requirements: readonly BundleRequirement[] = [],
    public agentsFiles: string[] = [],
    authored: readonly string[] = []
  ) {
    for (const requirement of requirements) {
      this.requirements.set(requirement.name, requirement);
    }
    for (const directory of authored) {
      this.authoredDirectories.add(directory);
    }
  }

  /**
   * The directories of the bundles the project writes itself, sorted.
   */
  public get authored(): string[] {
    return [...this.authoredDirectories].sort();
  }

  /**
   * Declares a bundle the project writes itself.
   *
   * @param directory the directory of the bundle, relative to the project root
   */
  public addAuthored(directory: string): void {
    this.authoredDirectories.add(ProjectManifest.authoredDirectory(directory));
  }

  /**
   * The bundles of the project, sorted by name.
   */
  public get bundles(): BundleRequirement[] {
    return [...this.requirements.values()].sort((left, right) =>
      left.name.localeCompare(right.name)
    );
  }

  /**
   * Returns the requirement of a bundle.
   *
   * @param name the bundle name
   */
  public get(name: string): BundleRequirement | undefined {
    return this.requirements.get(name);
  }

  /**
   * Adds or replaces a bundle.
   *
   * @param requirement the requirement
   */
  public set(requirement: BundleRequirement): void {
    this.requirements.set(requirement.name, requirement);
  }

  /**
   * Removes a bundle.
   *
   * @param name the bundle name
   * @returns whether the bundle was in the manifest
   */
  public remove(name: string): boolean {
    return this.requirements.delete(name);
  }

  /**
   * Writes the manifest.
   *
   * @param path path of `okfpm.yaml`
   */
  public async save(path: string): Promise<void> {
    const bundles = Object.fromEntries(
      this.bundles.map((requirement) => [
        requirement.name,
        requirement.specification,
      ])
    );
    const authored = this.authored;
    await writeFile(
      path,
      stringify({
        bundles,
        ...(authored.length > 0 ? { authored } : {}),
        agentsFiles: this.agentsFiles,
      })
    );
  }
}
