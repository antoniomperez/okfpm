import { Digest } from './digest.js';
import { OciManifest, OciMediaTypes } from './oci-manifest.js';
import { OciReference } from './oci-reference.js';
import {
  AuthenticationChallenge,
  FetchFunction,
  RegistryAuthenticator,
} from './registry-authenticator.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * Options for the {@link RegistryClient}.
 */
export interface RegistryClientOptions {
  /**
   * Use plain HTTP for every registry. Registries on the local machine always use plain HTTP.
   *
   * @default false
   */
  readonly plainHttp?: boolean;
}

/**
 * The kind of access a request needs.
 */
type Access = 'pull' | 'pull,push';

/**
 * A client of the OCI Distribution API that pushes and pulls blobs and manifests.
 */
export class RegistryClient {
  private readonly plainHttp: boolean;

  /**
   * @param authenticator answers authentication challenges
   * @param fetchFunction performs HTTP requests
   * @param options the client options
   */
  public constructor(
    private readonly authenticator: RegistryAuthenticator,
    private readonly fetchFunction: FetchFunction = fetch,
    options: RegistryClientOptions = {}
  ) {
    this.plainHttp = options.plainHttp ?? false;
  }

  /**
   * Whether a blob already exists in a repository.
   *
   * @param reference the repository
   * @param digest the blob digest
   */
  public async hasBlob(
    reference: OciReference,
    digest: Digest
  ): Promise<boolean> {
    const response = await this.request(
      reference,
      'pull',
      `/blobs/${digest.toString()}`,
      { method: 'HEAD' }
    );
    if (response.status === 404) {
      return false;
    }
    await this.ensureOk(response, `check blob ${digest.toString()}`);
    return true;
  }

  /**
   * Uploads a blob unless the repository already has it.
   *
   * @param reference the repository
   * @param content the blob content
   */
  public async pushBlob(
    reference: OciReference,
    content: Buffer
  ): Promise<Digest> {
    const digest = Digest.of(content);
    if (await this.hasBlob(reference, digest)) {
      return digest;
    }
    const start = await this.request(
      reference,
      'pull,push',
      '/blobs/uploads/',
      {
        method: 'POST',
        headers: { 'Content-Length': '0' },
      }
    );
    await this.ensureOk(start, 'start blob upload');
    const location = start.headers.get('location');
    if (!location) {
      throw new OkfpmError(
        `${reference.registry} did not return an upload location.`
      );
    }
    const uploadUrl = new URL(location, this.baseUrl(reference));
    uploadUrl.searchParams.set('digest', digest.toString());
    const upload = await this.requestUrl(
      reference,
      'pull,push',
      uploadUrl.toString(),
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(content.length),
        },
        body: new Uint8Array(content),
      }
    );
    await this.ensureOk(upload, `upload blob ${digest.toString()}`);
    return digest;
  }

  /**
   * Downloads a blob and checks its digest.
   *
   * @param reference the repository
   * @param digest the blob digest
   */
  public async pullBlob(
    reference: OciReference,
    digest: Digest
  ): Promise<Buffer> {
    const response = await this.request(
      reference,
      'pull',
      `/blobs/${digest.toString()}`,
      { method: 'GET' }
    );
    await this.ensureOk(response, `download blob ${digest.toString()}`);
    const content = Buffer.from(await response.arrayBuffer());
    if (!digest.matches(content)) {
      throw new OkfpmError(
        `The blob ${digest.toString()} downloaded from ${reference.name} does not match its digest.`
      );
    }
    return content;
  }

  /**
   * Uploads a manifest under the tag of a reference.
   *
   * @param reference the repository and tag
   * @param manifest the manifest
   */
  public async pushManifest(
    reference: OciReference,
    manifest: OciManifest
  ): Promise<void> {
    const response = await this.request(
      reference,
      'pull,push',
      `/manifests/${reference.manifestReference}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': OciMediaTypes.MANIFEST },
        body: new Uint8Array(manifest.content),
      }
    );
    await this.ensureOk(response, `upload manifest ${reference.toString()}`);
  }

  /**
   * Downloads the manifest a reference points to.
   *
   * @param reference the repository and tag or digest
   */
  public async pullManifest(reference: OciReference): Promise<OciManifest> {
    const response = await this.request(
      reference,
      'pull',
      `/manifests/${reference.manifestReference}`,
      {
        method: 'GET',
        headers: { Accept: OciMediaTypes.MANIFEST },
      }
    );
    if (response.status === 404) {
      throw new OkfpmError(`${reference.toString()} was not found.`);
    }
    await this.ensureOk(response, `download manifest ${reference.toString()}`);
    const content = Buffer.from(await response.arrayBuffer());
    if (reference.digest && !reference.digest.matches(content)) {
      throw new OkfpmError(
        `The manifest of ${reference.toString()} does not match its digest.`
      );
    }
    return OciManifest.parse(content);
  }

  /**
   * Lists every tag of a repository.
   *
   * @param reference the repository
   */
  public async listTags(reference: OciReference): Promise<string[]> {
    const tags: string[] = [];
    let url: string | undefined =
      `${this.baseUrl(reference)}/v2/${reference.repository}/tags/list?n=1000`;
    while (url) {
      const response = await this.requestUrl(reference, 'pull', url, {
        method: 'GET',
      });
      if (response.status === 404) {
        return [];
      }
      await this.ensureOk(response, `list tags of ${reference.name}`);
      const body = (await response.json()) as { tags?: string[] | null };
      tags.push(...(body.tags ?? []));
      url = this.nextPage(reference, response.headers.get('link'));
    }
    return tags;
  }

  private nextPage(
    reference: OciReference,
    link: string | null
  ): string | undefined {
    const match = link ? /<([^>]+)>;\s*rel="?next"?/.exec(link) : null;
    return match
      ? new URL(match[1], this.baseUrl(reference)).toString()
      : undefined;
  }

  private baseUrl(reference: OciReference): string {
    const scheme = this.plainHttp || reference.isLocal ? 'http' : 'https';
    return `${scheme}://${reference.apiHost}`;
  }

  private request(
    reference: OciReference,
    access: Access,
    path: string,
    init: RequestInit
  ): Promise<Response> {
    return this.requestUrl(
      reference,
      access,
      `${this.baseUrl(reference)}/v2/${reference.repository}${path}`,
      init
    );
  }

  private async requestUrl(
    reference: OciReference,
    access: Access,
    url: string,
    init: RequestInit
  ): Promise<Response> {
    const scope = `repository:${reference.repository}:${access}`;
    const send = (authorization?: string): Promise<Response> =>
      this.fetchFunction(url, {
        ...init,
        headers: {
          ...(init.headers as Record<string, string>),
          ...(authorization ? { Authorization: authorization } : {}),
        },
      }).catch((error: Error) => {
        throw new OkfpmError(
          `Could not reach ${reference.registry}: ${error.message}`
        );
      });
    const response = await send(
      this.authenticator.cached(reference.registry, scope)
    );
    if (response.status !== 401) {
      return response;
    }
    const header = response.headers.get('www-authenticate');
    if (!header) {
      return response;
    }
    await response.body?.cancel();
    const authorization = await this.authenticator.authenticate(
      reference.registry,
      scope,
      AuthenticationChallenge.parse(header)
    );
    return send(authorization);
  }

  private async ensureOk(response: Response, action: string): Promise<void> {
    if (response.ok) {
      return;
    }
    const detail = await response.text().catch(() => '');
    if (response.status === 401 || response.status === 403) {
      throw new OkfpmError(
        `Not authorized to ${action}: check your credentials and permissions.`
      );
    }
    throw new OkfpmError(
      `Could not ${action}: ${response.status} ${response.statusText}${detail ? ` ${detail.slice(0, 300)}` : ''}`
    );
  }
}
