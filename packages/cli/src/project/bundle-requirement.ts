import { valid, validRange } from 'semver';
import { OkfpmError } from '../errors/okfpm-error.js';
import { OciReference } from '../oci/oci-reference.js';

/**
 * How a requirement selects the version to install.
 */
export enum RequirementKind {
  /**
   * A semver range such as `^1.2`, resolved against the semver tags of the repository.
   */
  RANGE = 'range',

  /**
   * One tag, such as `1.2.3` or `latest`.
   */
  TAG = 'tag',
}

/**
 * A bundle a project depends on, as written in `okfpm.yaml`: `<registry>/<repository>:<range or tag>`.
 */
export class BundleRequirement {
  /**
   * Parses a requirement.
   *
   * @param name the local name of the bundle, which is its directory under `.okf/`
   * @param specification the requirement, such as `ghcr.io/acme/runbooks:^1.2`
   */
  public static parse(name: string, specification: string): BundleRequirement {
    if (!BundleRequirement.NAME_PATTERN.test(name)) {
      throw new OkfpmError(
        `"${name}" is not a valid bundle name: use lowercase letters, digits, ".", "_" and "-".`
      );
    }
    const value = specification.trim();
    const lastSlash = value.lastIndexOf('/');
    const colon = value.lastIndexOf(':');
    if (value.includes('@') || colon <= lastSlash) {
      throw new OkfpmError(
        `"${specification}" must name a version: use <registry>/<repository>:<range or tag>.`
      );
    }
    const selector = value.slice(colon + 1);
    const repository = OciReference.parse(value.slice(0, colon));
    const kind =
      valid(selector) === null && validRange(selector) !== null
        ? RequirementKind.RANGE
        : RequirementKind.TAG;
    if (kind === RequirementKind.TAG) {
      repository.withTag(selector);
    }
    return new BundleRequirement(name, repository, selector, kind);
  }

  /**
   * The default local name of a bundle: the last segment of its repository.
   *
   * @param specification the requirement
   */
  public static defaultName(specification: string): string {
    const withoutSelector = specification.slice(
      0,
      specification.lastIndexOf(':')
    );
    return withoutSelector.slice(withoutSelector.lastIndexOf('/') + 1);
  }

  private static readonly NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;

  private constructor(
    public readonly name: string,
    public readonly repository: OciReference,
    public readonly selector: string,
    public readonly kind: RequirementKind
  ) {}

  /**
   * The requirement as written in `okfpm.yaml`.
   */
  public get specification(): string {
    return `${this.repository.name}:${this.selector}`;
  }
}
