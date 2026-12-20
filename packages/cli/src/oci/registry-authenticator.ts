import { CredentialProvider, RegistryCredential } from './credentials.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * The `fetch` function used to reach registries.
 */
export type FetchFunction = (
  input: string,
  init?: RequestInit
) => Promise<Response>;

/**
 * A challenge sent by a registry in a `WWW-Authenticate` header.
 */
export class AuthenticationChallenge {
  /**
   * Parses a `WWW-Authenticate` header.
   *
   * @param header the header value, such as `Bearer realm="https://ghcr.io/token",service="ghcr.io"`
   */
  public static parse(header: string): AuthenticationChallenge {
    const space = header.indexOf(' ');
    const scheme = (
      space === -1 ? header : header.slice(0, space)
    ).toLowerCase();
    const parameters: Record<string, string> = {};
    const pattern = /([a-zA-Z_]+)=(?:"([^"]*)"|([^,\s]*))/g;
    for (const match of header.slice(space + 1).matchAll(pattern)) {
      parameters[match[1].toLowerCase()] = match[2] ?? match[3];
    }
    return new AuthenticationChallenge(scheme, parameters);
  }

  /**
   * @param scheme the lowercase authentication scheme, `bearer` or `basic`
   * @param parameters the challenge parameters
   */
  public constructor(
    public readonly scheme: string,
    public readonly parameters: Readonly<Record<string, string>>
  ) {}
}

/**
 * Answers registry authentication challenges with the Basic scheme or the Docker token flow,
 * and caches the resulting `Authorization` header per registry and scope.
 */
export class RegistryAuthenticator {
  private readonly cache = new Map<string, string>();

  /**
   * @param credentials finds the credential of each registry
   * @param fetchFunction performs HTTP requests
   */
  public constructor(
    private readonly credentials: CredentialProvider,
    private readonly fetchFunction: FetchFunction = fetch
  ) {}

  /**
   * Returns the cached `Authorization` header for a registry and scope.
   *
   * @param registry the registry host
   * @param scope the token scope
   */
  public cached(registry: string, scope: string): string | undefined {
    return this.cache.get(this.key(registry, scope));
  }

  /**
   * Answers a challenge and caches the `Authorization` header obtained.
   *
   * @param registry the registry host as written in references
   * @param scope the token scope, such as `repository:acme/runbooks:pull`
   * @param challenge the challenge sent by the registry
   */
  public async authenticate(
    registry: string,
    scope: string,
    challenge: AuthenticationChallenge
  ): Promise<string> {
    const credential = await this.credentials.find(registry);
    let header: string;
    if (challenge.scheme === 'basic') {
      if (!credential) {
        throw new OkfpmError(
          `${registry} requires credentials: run "docker login ${registry}" or set OKFPM_REGISTRY_*.`
        );
      }
      header = this.basic(credential);
    } else if (challenge.scheme === 'bearer') {
      header = `Bearer ${await this.requestToken(registry, scope, challenge, credential)}`;
    } else {
      throw new OkfpmError(
        `${registry} asks for the unsupported "${challenge.scheme}" authentication scheme.`
      );
    }
    this.cache.set(this.key(registry, scope), header);
    return header;
  }

  private async requestToken(
    registry: string,
    scope: string,
    challenge: AuthenticationChallenge,
    credential: RegistryCredential | undefined
  ): Promise<string> {
    const realm = challenge.parameters.realm;
    if (!realm) {
      throw new OkfpmError(
        `${registry} sent a Bearer challenge without a realm.`
      );
    }
    const url = new URL(realm);
    if (challenge.parameters.service) {
      url.searchParams.set('service', challenge.parameters.service);
    }
    url.searchParams.set('scope', scope);
    const headers: Record<string, string> = {};
    if (credential) {
      headers.Authorization = this.basic(credential);
    }
    const response = await this.fetchFunction(url.toString(), { headers });
    if (response.status === 401 || response.status === 403) {
      throw new OkfpmError(
        credential
          ? `${registry} rejected the credentials for ${scope}.`
          : `${registry} requires credentials for ${scope}: run "docker login ${registry}" or set OKFPM_REGISTRY_*.`
      );
    }
    if (!response.ok) {
      throw new OkfpmError(
        `${registry} token endpoint answered ${response.status} ${response.statusText}.`
      );
    }
    const body = (await response.json()) as {
      token?: string;
      access_token?: string;
    };
    const token = body.token ?? body.access_token;
    if (!token) {
      throw new OkfpmError(`${registry} token endpoint returned no token.`);
    }
    return token;
  }

  private basic(credential: RegistryCredential): string {
    return `Basic ${Buffer.from(`${credential.username}:${credential.password}`).toString('base64')}`;
  }

  private key(registry: string, scope: string): string {
    return `${registry} ${scope}`;
  }
}
