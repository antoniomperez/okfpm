import { readFile, writeFile } from 'node:fs/promises';
import { isMap, parseDocument, stringify } from 'yaml';
import { BundleRequirement } from './bundle-requirement.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * The bundles a project depends on and the agent instruction files okfpm maintains, stored in `.okf/okfpm.yaml`.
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
    return new ProjectManifest(requirements, agentsFiles);
  }

  private readonly requirements = new Map<string, BundleRequirement>();

  /**
   * @param requirements the bundles of the project
   * @param agentsFiles the agent instruction files, relative to the project root
   */
  public constructor(
    requirements: readonly BundleRequirement[] = [],
    public agentsFiles: string[] = []
  ) {
    for (const requirement of requirements) {
      this.requirements.set(requirement.name, requirement);
    }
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
    await writeFile(
      path,
      stringify({ bundles, agentsFiles: this.agentsFiles })
    );
  }
}
