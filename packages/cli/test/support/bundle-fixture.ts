import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/**
 * A temporary directory holding a bundle written from a map of files.
 */
export class BundleFixture {
  /**
   * A small valid bundle.
   */
  public static readonly VALID: Readonly<Record<string, string>> = {
    'index.md': [
      '---',
      'okf_version: "0.3"',
      'title: Runbooks',
      'description: Operational procedures',
      'license: Apache-2.0',
      'x-okfpm-repository: registry.example.com/acme/runbooks',
      '---',
      '# Runbooks',
      '',
      '* [Restart](ops/restart.md) - How to restart the service',
      '',
    ].join('\n'),
    'ops/index.md': '# Ops\n\n* [Restart](restart.md)\n',
    'ops/restart.md':
      '---\ntype: procedure\ntitle: Restart\n---\n# Restart\n\nRun the restart job.\n',
    'README.md': '# Not a concept\n',
  };

  /**
   * Creates a fixture.
   *
   * @param files the files to write, keyed by relative path
   */
  public static async create(
    files: Readonly<Record<string, string>> = BundleFixture.VALID
  ): Promise<BundleFixture> {
    const root = await mkdtemp(join(tmpdir(), 'okfpm-test-'));
    const fixture = new BundleFixture(root);
    for (const [path, content] of Object.entries(files)) {
      await fixture.write(path, content);
    }
    return fixture;
  }

  private constructor(public readonly root: string) {}

  /**
   * Path of the bundle directory inside the fixture.
   */
  public get bundleDirectory(): string {
    return join(this.root, 'bundle');
  }

  /**
   * Writes a file of the bundle.
   *
   * @param path relative path inside the bundle
   * @param content file content
   */
  public async write(path: string, content: string): Promise<void> {
    const target = join(this.bundleDirectory, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }

  /**
   * Removes the fixture.
   */
  public async dispose(): Promise<void> {
    await rm(this.root, { recursive: true, force: true });
  }
}
