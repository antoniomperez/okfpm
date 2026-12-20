import { createHash } from 'node:crypto';
import { FetchFunction } from '../../src/oci/registry-authenticator.js';

/**
 * Options of the {@link FakeRegistry}.
 */
export interface FakeRegistryOptions {
  /**
   * Require a Bearer token obtained with these Basic credentials.
   */
  readonly credentials?: {
    readonly username: string;
    readonly password: string;
  };
}

/**
 * An in-memory OCI Distribution registry exposed as a `fetch` function.
 */
export class FakeRegistry {
  /**
   * Host the fake registry answers for.
   */
  public static readonly HOST = 'registry.example.com';

  /**
   * Token handed out by the fake token endpoint.
   */
  public static readonly TOKEN = 'fake-token';

  /**
   * Stored blobs, keyed by digest.
   */
  public readonly blobs = new Map<string, Buffer>();

  /**
   * Stored manifests, keyed by `repository@reference`.
   */
  public readonly manifests = new Map<string, Buffer>();

  /**
   * Every request received, as `METHOD path`.
   */
  public readonly requests: string[] = [];

  private uploadCounter = 0;

  /**
   * @param options the registry options
   */
  public constructor(private readonly options: FakeRegistryOptions = {}) {}

  /**
   * The registry as a `fetch` function.
   */
  public get fetch(): FetchFunction {
    return (input, init) => this.handle(new URL(input), init ?? {});
  }

  private async handle(url: URL, init: RequestInit): Promise<Response> {
    const method = init.method ?? 'GET';
    this.requests.push(`${method} ${url.pathname}`);
    const headers = new Headers(init.headers);
    if (url.pathname === '/token') {
      return this.token(headers);
    }
    if (
      this.options.credentials &&
      headers.get('authorization') !== `Bearer ${FakeRegistry.TOKEN}`
    ) {
      return new Response('unauthorized', {
        status: 401,
        headers: {
          'WWW-Authenticate': `Bearer realm="https://${FakeRegistry.HOST}/token",service="${FakeRegistry.HOST}"`,
        },
      });
    }
    const match = /^\/v2\/(.+)\/(blobs|manifests|tags)\/(.*)$/.exec(
      url.pathname
    );
    if (!match) {
      return new Response('not found', { status: 404 });
    }
    const [, repository, kind, rest] = match;
    if (kind === 'blobs') {
      return this.blob(method, repository, rest, url, init);
    }
    if (kind === 'manifests') {
      return this.manifest(method, repository, rest, init);
    }
    return this.tags(repository);
  }

  private token(headers: Headers): Response {
    const expected = this.options.credentials
      ? `Basic ${Buffer.from(`${this.options.credentials.username}:${this.options.credentials.password}`).toString('base64')}`
      : undefined;
    if (expected && headers.get('authorization') !== expected) {
      return new Response('denied', { status: 401 });
    }
    return Response.json({ token: FakeRegistry.TOKEN });
  }

  private async blob(
    method: string,
    repository: string,
    rest: string,
    url: URL,
    init: RequestInit
  ): Promise<Response> {
    if (rest === 'uploads/' && method === 'POST') {
      this.uploadCounter++;
      return new Response(null, {
        status: 202,
        headers: {
          Location: `/v2/${repository}/blobs/uploads/${this.uploadCounter}`,
        },
      });
    }
    if (rest.startsWith('uploads/') && method === 'PUT') {
      const content = Buffer.from(init.body as Uint8Array);
      const digest = url.searchParams.get('digest')!;
      if (
        `sha256:${createHash('sha256').update(content).digest('hex')}` !==
        digest
      ) {
        return new Response('digest mismatch', { status: 400 });
      }
      this.blobs.set(digest, content);
      return new Response(null, { status: 201 });
    }
    const content = this.blobs.get(rest);
    if (!content) {
      return new Response(null, { status: 404 });
    }
    return new Response(method === 'HEAD' ? null : new Uint8Array(content), {
      status: 200,
    });
  }

  private async manifest(
    method: string,
    repository: string,
    reference: string,
    init: RequestInit
  ): Promise<Response> {
    if (method === 'PUT') {
      const content = Buffer.from(init.body as Uint8Array);
      const digest = `sha256:${createHash('sha256').update(content).digest('hex')}`;
      this.manifests.set(`${repository}@${reference}`, content);
      this.manifests.set(`${repository}@${digest}`, content);
      return new Response(null, {
        status: 201,
        headers: { 'Docker-Content-Digest': digest },
      });
    }
    const content = this.manifests.get(`${repository}@${reference}`);
    if (!content) {
      return new Response('unknown manifest', { status: 404 });
    }
    return new Response(new Uint8Array(content), {
      status: 200,
      headers: { 'Content-Type': 'application/vnd.oci.image.manifest.v1+json' },
    });
  }

  private tags(repository: string): Response {
    const tags = [...this.manifests.keys()]
      .filter(
        (key) => key.startsWith(`${repository}@`) && !key.includes('@sha256:')
      )
      .map((key) => key.slice(repository.length + 1));
    return Response.json({ name: repository, tags });
  }
}
