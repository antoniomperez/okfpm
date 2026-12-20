import { Digest } from './digest.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * A reference to an artifact in an OCI registry, such as `ghcr.io/acme/runbooks:1.2.0`.
 */
export class OciReference {
  /**
   * Registry host of Docker Hub as written by users.
   */
  public static readonly DOCKER_HUB = 'docker.io';

  /**
   * Parses a reference.
   *
   * @param value a reference such as `registry/repository:tag` or `registry/repository@sha256:...`
   */
  public static parse(value: string): OciReference {
    let rest = value.trim();
    let digest: Digest | undefined;
    const at = rest.indexOf('@');
    if (at !== -1) {
      digest = Digest.parse(rest.slice(at + 1));
      rest = rest.slice(0, at);
    }
    let tag: string | undefined;
    const lastSlash = rest.lastIndexOf('/');
    const colon = rest.lastIndexOf(':');
    if (colon > lastSlash) {
      tag = rest.slice(colon + 1);
      rest = rest.slice(0, colon);
    }
    const slash = rest.indexOf('/');
    let registry: string;
    let repository: string;
    const first = slash === -1 ? '' : rest.slice(0, slash);
    if (
      slash !== -1 &&
      (first.includes('.') || first.includes(':') || first === 'localhost')
    ) {
      registry = first;
      repository = rest.slice(slash + 1);
    } else {
      registry = OciReference.DOCKER_HUB;
      repository = slash === -1 ? `library/${rest}` : rest;
    }
    return new OciReference(registry, repository, tag, digest);
  }

  private static readonly DOCKER_HUB_API = 'registry-1.docker.io';

  private static readonly REPOSITORY_PATTERN =
    /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)*$/;

  private static readonly TAG_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;

  /**
   * @param registry the registry host, with an optional port
   * @param repository the repository path inside the registry
   * @param tag the tag, if the reference has one
   * @param digest the manifest digest, if the reference has one
   */
  public constructor(
    public readonly registry: string,
    public readonly repository: string,
    public readonly tag?: string,
    public readonly digest?: Digest
  ) {
    if (!OciReference.REPOSITORY_PATTERN.test(repository)) {
      throw new OkfpmError(
        `"${repository}" is not a valid OCI repository name.`
      );
    }
    if (tag !== undefined && !OciReference.TAG_PATTERN.test(tag)) {
      throw new OkfpmError(`"${tag}" is not a valid OCI tag.`);
    }
  }

  /**
   * Host that serves the registry API.
   */
  public get apiHost(): string {
    return this.registry === OciReference.DOCKER_HUB
      ? OciReference.DOCKER_HUB_API
      : this.registry;
  }

  /**
   * Whether the registry runs on the local machine.
   */
  public get isLocal(): boolean {
    const host = this.registry.split(':')[0];
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  }

  /**
   * The tag or digest that identifies the manifest, preferring the digest.
   */
  public get manifestReference(): string {
    if (this.digest) {
      return this.digest.toString();
    }
    if (this.tag) {
      return this.tag;
    }
    throw new OkfpmError(`${this.toString()} has neither a tag nor a digest.`);
  }

  /**
   * Returns a copy of the reference with another tag and no digest.
   *
   * @param tag the new tag
   */
  public withTag(tag: string): OciReference {
    return new OciReference(this.registry, this.repository, tag);
  }

  /**
   * Returns a copy of the reference pinned to a digest.
   *
   * @param digest the manifest digest
   */
  public withDigest(digest: Digest): OciReference {
    return new OciReference(this.registry, this.repository, this.tag, digest);
  }

  /**
   * Returns the reference without tag or digest.
   */
  public get name(): string {
    return `${this.registry}/${this.repository}`;
  }

  /**
   * Returns the reference in its canonical form.
   */
  public toString(): string {
    return `${this.name}${this.tag ? `:${this.tag}` : ''}${this.digest ? `@${this.digest.toString()}` : ''}`;
  }
}
