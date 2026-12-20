import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FakeRegistry } from './fake-registry.js';
import { BundleArchive } from '../../src/bundle/bundle-archive.js';
import { Bundle } from '../../src/bundle/bundle.js';
import { EnvironmentCredentialProvider } from '../../src/oci/credentials.js';
import { OciReference } from '../../src/oci/oci-reference.js';
import { RegistryAuthenticator } from '../../src/oci/registry-authenticator.js';
import { RegistryClient } from '../../src/oci/registry-client.js';
import { BlobCache } from '../../src/project/blob-cache.js';
import { OkfLayout } from '../../src/project/okf-layout.js';
import { ProjectInstaller } from '../../src/project/project-installer.js';
import { BundleFetcher } from '../../src/publishing/bundle-fetcher.js';
import { BundlePublisher } from '../../src/publishing/bundle-publisher.js';

/**
 * A consumer project in a temporary directory, an in-memory registry and a private cache.
 */
export class ProjectScenario {
  /**
   * Creates a scenario.
   */
  public static async create(): Promise<ProjectScenario> {
    const root = await mkdtemp(join(tmpdir(), 'okfpm-project-'));
    return new ProjectScenario(root);
  }

  /**
   * Builds the files of a small bundle.
   *
   * @param title the bundle title
   * @param body the body of its concept
   */
  public static bundleFiles(
    title: string,
    body: string
  ): Record<string, string> {
    return {
      'index.md': `---\ntitle: ${title}\ndescription: ${title} knowledge\n---\n# ${title}\n\n* [Concept](concept.md)\n`,
      'concept.md': `---\ntype: guide\n---\n${body}\n`,
    };
  }

  /**
   * The in-memory registry.
   */
  public readonly registry = new FakeRegistry();

  /**
   * The project layout.
   */
  public readonly layout: OkfLayout;

  /**
   * The cache directory.
   */
  public readonly cacheDirectory: string;

  private readonly client: RegistryClient;

  private constructor(public readonly root: string) {
    this.layout = new OkfLayout(join(root, 'project'));
    this.cacheDirectory = join(root, 'cache');
    this.client = new RegistryClient(
      new RegistryAuthenticator(
        new EnvironmentCredentialProvider({}),
        this.registry.fetch
      ),
      this.registry.fetch
    );
  }

  /**
   * Creates an installer for the project.
   */
  public installer(): ProjectInstaller {
    return new ProjectInstaller(
      this.layout,
      this.client,
      new BundleFetcher(this.client),
      new BlobCache(this.cacheDirectory)
    );
  }

  /**
   * Publishes a bundle to the registry.
   *
   * @param repository the repository, such as `acme/runbooks`
   * @param tag the tag
   * @param files the bundle files
   */
  public async publish(
    repository: string,
    tag: string,
    files: Readonly<Record<string, string>>
  ): Promise<void> {
    const bundle = new Bundle(
      Object.entries(files).map(([path, content]) => ({
        path,
        content: Buffer.from(content),
      }))
    );
    await new BundlePublisher(this.client).publish(
      new BundleArchive().pack(bundle),
      OciReference.parse(`${FakeRegistry.HOST}/${repository}:${tag}`)
    );
  }

  /**
   * Removes the scenario files.
   */
  public async dispose(): Promise<void> {
    await rm(this.root, { recursive: true, force: true });
  }
}
