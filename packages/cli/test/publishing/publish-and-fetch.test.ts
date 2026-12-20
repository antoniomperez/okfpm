import { afterEach, describe, expect, it } from 'vitest';
import { BundleArchive } from '../../src/bundle/bundle-archive.js';
import { BundleReader } from '../../src/bundle/bundle-reader.js';
import { EnvironmentCredentialProvider } from '../../src/oci/credentials.js';
import { OciMediaTypes } from '../../src/oci/oci-manifest.js';
import { OciReference } from '../../src/oci/oci-reference.js';
import {
  AuthenticationChallenge,
  RegistryAuthenticator,
} from '../../src/oci/registry-authenticator.js';
import { RegistryClient } from '../../src/oci/registry-client.js';
import { BundleFetcher } from '../../src/publishing/bundle-fetcher.js';
import { BundlePublisher } from '../../src/publishing/bundle-publisher.js';
import { BundleFixture } from '../support/bundle-fixture.js';
import { FakeRegistry } from '../support/fake-registry.js';

class Scenario {
  public static create(
    registry: FakeRegistry,
    environment: NodeJS.ProcessEnv = {}
  ): Scenario {
    const client = new RegistryClient(
      new RegistryAuthenticator(
        new EnvironmentCredentialProvider(environment),
        registry.fetch
      ),
      registry.fetch
    );
    return new Scenario(
      new BundlePublisher(client),
      new BundleFetcher(client),
      client
    );
  }

  private constructor(
    public readonly publisher: BundlePublisher,
    public readonly fetcher: BundleFetcher,
    public readonly client: RegistryClient
  ) {}
}

describe('AuthenticationChallenge', () => {
  it('parses a Bearer challenge', () => {
    const challenge = AuthenticationChallenge.parse(
      'Bearer realm="https://ghcr.io/token",service="ghcr.io",scope="repository:a/b:pull"'
    );
    expect(challenge.scheme).toBe('bearer');
    expect(challenge.parameters).toEqual({
      realm: 'https://ghcr.io/token',
      service: 'ghcr.io',
      scope: 'repository:a/b:pull',
    });
  });
});

describe('BundlePublisher and BundleFetcher', () => {
  const reference = OciReference.parse(
    `${FakeRegistry.HOST}/acme/runbooks:1.0.0`
  );
  let fixture: BundleFixture;

  afterEach(async () => fixture?.dispose());

  it('publishes an artifact with the bundle type, one layer and annotations from index.md', async () => {
    fixture = await BundleFixture.create();
    const registry = new FakeRegistry();
    const packed = new BundleArchive().pack(
      await new BundleReader().read(fixture.bundleDirectory)
    );
    const result = await Scenario.create(registry).publisher.publish(
      packed,
      reference
    );
    const manifest = result.manifest.document;
    expect(manifest.artifactType).toBe(OciMediaTypes.BUNDLE_ARTIFACT);
    expect(manifest.config.mediaType).toBe(OciMediaTypes.EMPTY_CONFIG);
    expect(manifest.layers).toHaveLength(1);
    expect(manifest.layers[0]).toMatchObject({
      mediaType: OciMediaTypes.BUNDLE_LAYER,
      digest: packed.digest.toString(),
    });
    expect(manifest.annotations).toEqual({
      'org.opencontainers.image.title': 'Runbooks',
      'org.opencontainers.image.description': 'Operational procedures',
      'org.opencontainers.image.licenses': 'Apache-2.0',
      'dev.okfpm.okf.version': '0.3',
    });
    expect(result.reference.digest?.equals(result.manifest.digest)).toBe(true);
  });

  it('gives the same manifest digest when the same bundle is published twice and skips existing blobs', async () => {
    fixture = await BundleFixture.create();
    const registry = new FakeRegistry();
    const scenario = Scenario.create(registry);
    const bundle = await new BundleReader().read(fixture.bundleDirectory);
    const first = await scenario.publisher.publish(
      new BundleArchive().pack(bundle),
      reference
    );
    const uploadsBefore = registry.requests.filter((request) =>
      request.startsWith('POST')
    ).length;
    const second = await scenario.publisher.publish(
      new BundleArchive().pack(bundle),
      reference
    );
    expect(second.manifest.digest.equals(first.manifest.digest)).toBe(true);
    expect(
      registry.requests.filter((request) => request.startsWith('POST')).length
    ).toBe(uploadsBefore);
  });

  it('gives one manifest digest to the same bundle under every tag', async () => {
    fixture = await BundleFixture.create();
    const registry = new FakeRegistry();
    const scenario = Scenario.create(registry);
    const bundle = await new BundleReader().read(fixture.bundleDirectory);
    const version = await scenario.publisher.publish(
      new BundleArchive().pack(bundle),
      reference
    );
    const latest = await scenario.publisher.publish(
      new BundleArchive().pack(bundle),
      reference.withTag('latest')
    );
    expect(latest.manifest.digest.equals(version.manifest.digest)).toBe(true);
    expect(version.manifest.document.annotations).not.toHaveProperty(
      'org.opencontainers.image.version'
    );
  });

  it('fetches exactly what was published, with token authentication', async () => {
    fixture = await BundleFixture.create();
    const registry = new FakeRegistry({
      credentials: { username: 'me', password: 'secret' },
    });
    const scenario = Scenario.create(registry, {
      OKFPM_REGISTRY_HOST: FakeRegistry.HOST,
      OKFPM_REGISTRY_USERNAME: 'me',
      OKFPM_REGISTRY_PASSWORD: 'secret',
    });
    const bundle = await new BundleReader().read(fixture.bundleDirectory);
    const published = await scenario.publisher.publish(
      new BundleArchive().pack(bundle),
      reference
    );
    const fetched = await scenario.fetcher.fetch(reference);
    expect(fetched.bundle.entries).toEqual(bundle.entries);
    expect(fetched.reference.digest?.equals(published.manifest.digest)).toBe(
      true
    );
    expect(await scenario.client.listTags(reference)).toEqual(['1.0.0']);
  });

  it('reports missing credentials', async () => {
    fixture = await BundleFixture.create();
    const registry = new FakeRegistry({
      credentials: { username: 'me', password: 'secret' },
    });
    await expect(
      Scenario.create(registry).fetcher.inspect(reference)
    ).rejects.toThrow(/requires credentials/);
  });

  it('refuses artifacts that are not bundles', async () => {
    const registry = new FakeRegistry();
    registry.manifests.set(
      'acme/runbooks@1.0.0',
      Buffer.from(
        JSON.stringify({
          schemaVersion: 2,
          mediaType: OciMediaTypes.MANIFEST,
          config: {
            mediaType: 'application/vnd.oci.image.config.v1+json',
            digest: 'sha256:00',
            size: 0,
          },
          layers: [],
        })
      )
    );
    await expect(
      Scenario.create(registry).fetcher.inspect(reference)
    ).rejects.toThrow(/is not an okfpm bundle/);
  });

  it('reports a reference that does not exist', async () => {
    await expect(
      Scenario.create(new FakeRegistry()).fetcher.fetch(reference)
    ).rejects.toThrow(/was not found/);
  });
});
