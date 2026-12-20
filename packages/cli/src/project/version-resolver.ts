import { maxSatisfying, prerelease, rsort, valid } from 'semver';
import { BundleRequirement, RequirementKind } from './bundle-requirement.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * Picks the tag to install for a requirement among the tags of its repository.
 */
export class VersionResolver {
  /**
   * Picks the tag of a requirement.
   *
   * @param requirement the requirement
   * @param tags every tag of the repository
   * @returns the highest semver tag that satisfies a range, or the tag itself
   */
  public resolve(
    requirement: BundleRequirement,
    tags: readonly string[]
  ): string {
    if (requirement.kind === RequirementKind.TAG) {
      if (!tags.includes(requirement.selector)) {
        throw new OkfpmError(
          `${requirement.repository.name} has no tag "${requirement.selector}".`
        );
      }
      return requirement.selector;
    }
    const versions = new Map<string, string>();
    for (const tag of tags) {
      const version = valid(tag);
      if (version !== null && !versions.has(version)) {
        versions.set(version, tag);
      }
    }
    const best = maxSatisfying([...versions.keys()], requirement.selector);
    if (best === null) {
      throw new OkfpmError(
        `No tag of ${requirement.repository.name} satisfies "${requirement.selector}".`
      );
    }
    return versions.get(best)!;
  }

  /**
   * Picks the highest semver tag of a repository, whatever the requirement. Pre-releases are
   * ignored, as ranges ignore them.
   *
   * @param tags every tag of the repository
   * @returns the tag, or `undefined` when no tag is a release version
   */
  public latest(tags: readonly string[]): string | undefined {
    const versions = tags.filter(
      (tag) => valid(tag) !== null && prerelease(tag) === null
    );
    const [highest] = rsort(versions.map((tag) => valid(tag)!));
    return highest === undefined
      ? undefined
      : versions.find((tag) => valid(tag) === highest);
  }
}
