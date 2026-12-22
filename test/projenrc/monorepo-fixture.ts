import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Testing } from 'projen';
import {
  ClaudeCodeHooksProject,
  ClaudeMarketplace,
  ClaudePlugin,
  ClaudePluginValidation,
  CodeStyle,
  DocsPublishing,
  EndToEndTests,
  IntegrationTests,
  KnowledgeBundles,
  OkfpmCliProject,
  OkfpmRootProject,
  ReleaseVersion,
  StarlightDocsProject,
  UnifiedRelease,
} from '../../projenrc';

/**
 * Options of a synthesized monorepo that differ between tests.
 */
export interface MonorepoFixtureOptions {
  /**
   * Token of the Cloudflare Web Analytics site of the documentation.
   *
   * @default - no analytics
   */
  readonly cloudflareWebAnalyticsToken?: string;
}

/**
 * The monorepo as `.projenrc.ts` builds it, synthesized into a temporary directory.
 */
export class MonorepoFixture {
  /**
   * Builds and synthesizes the monorepo.
   *
   * @param version the shared release version
   * @param options the options that differ between tests
   */
  public static synth(
    version: string = '1.4.0',
    options: MonorepoFixtureOptions = {}
  ): MonorepoFixture {
    const previous = process.cwd();
    const outdir = mkdtempSync(join(tmpdir(), 'okfpm-projenrc-'));
    process.chdir(outdir);
    try {
      MonorepoFixture.writeKnowledge(outdir);
      const releaseVersion = new ReleaseVersion(version);
      const repository = 'https://github.com/example/okfpm';
      const owner = { name: 'example' };
      const root = new OkfpmRootProject({
        repository,
        workspacePackages: ['packages/*', 'docs'],
      });
      const cli = new OkfpmCliProject({
        parent: root,
        version: releaseVersion,
        repository,
      });
      const plugin = new ClaudePlugin(root, {
        name: 'okfpm',
        description: 'Plugin',
        version: releaseVersion,
        author: owner,
        dependencies: [{ name: 'okf', marketplace: 'open-knowledge-format' }],
        npmDependencies: { okfpm: releaseVersion.value },
      });
      const marketplace = new ClaudeMarketplace(root, {
        name: 'okfpm',
        description: 'Marketplace',
        version: releaseVersion,
        owner,
        allowCrossMarketplaceDependenciesOn: ['open-knowledge-format'],
      });
      marketplace.addPlugin(plugin);
      const release = new UnifiedRelease(root, {
        packages: [cli],
        plugins: [plugin],
        credentials: root.credentials,
        pnpmVersion: CodeStyle.PNPM_VERSION,
        majorVersion: 1,
        prerelease: 'rc',
      });
      new IntegrationTests(root, {
        project: cli,
        pnpmVersion: CodeStyle.PNPM_VERSION,
      });
      const e2e = new EndToEndTests(root, {
        project: cli,
        pnpmVersion: CodeStyle.PNPM_VERSION,
        buildNodeVersion: CodeStyle.WORKFLOW_NODE_VERSION,
        nodeVersions: [CodeStyle.MIN_NODE_VERSION, '24'],
      });
      const hooks = new ClaudeCodeHooksProject({
        parent: root,
        plugin,
        cliPackageName: 'okfpm',
      });
      plugin.addHook(
        'PreToolUse',
        hooks.hook('pre-tool-use', {
          matcher: 'Edit|Write|MultiEdit|NotebookEdit',
          timeout: 10,
        })
      );
      plugin.addHook(
        'SessionStart',
        hooks.hook('session-start', { matcher: 'startup|resume' })
      );
      plugin.addHook('Stop', hooks.hook('stop'));
      plugin.addMod({
        module: './okfpm-mod.tsx',
        types: './types/index.d.ts',
      });
      new ClaudePluginValidation(root, {
        marketplace,
        nodeVersion: CodeStyle.WORKFLOW_NODE_VERSION,
      });
      plugin.addLocalPackageTask({
        taskName: 'plugin:link',
        buildCommand: `pnpm --filter okfpm run ${e2e.prepareTask.name}`,
        tarball: `packages/cli/dist/js/okfpm-${version}.tgz`,
      });
      const docs = new StarlightDocsProject({
        parent: root,
        cli,
        cliExecutable: cli.cliBundle,
        title: 'okfpm',
        description: 'Docs',
        site: 'https://example.github.io',
        basePath: '/okfpm',
        repository,
        minNodeVersion: CodeStyle.DOCS_MIN_NODE_VERSION,
        cloudflareWebAnalyticsToken: options.cloudflareWebAnalyticsToken,
        sidebar: [{ label: 'Guides', directory: 'guides' }],
      });
      new KnowledgeBundles(root, {
        cli,
        cliExecutable: cli.cliBundle,
        release,
        registry: 'ghcr.io',
        nodeVersion: CodeStyle.WORKFLOW_NODE_VERSION,
        pnpmVersion: CodeStyle.PNPM_VERSION,
      });
      new DocsPublishing(root, {
        docs,
        cli,
        release,
        nodeVersion: CodeStyle.WORKFLOW_NODE_VERSION,
        pnpmVersion: CodeStyle.PNPM_VERSION,
      });
      return new MonorepoFixture(Testing.synth(root, { parseJson: true }));
    } finally {
      process.chdir(previous);
    }
  }

  private static writeKnowledge(outdir: string): void {
    const bundles: Record<string, string> = {
      okfpm:
        '---\nokf_version: "0.3"\ntitle: "okfpm knowledge"\nx-okfpm-repository: "ghcr.io/example/okfpm-knowledge"\n---\n# okfpm\n',
      notes: '---\nokf_version: "0.3"\ntitle: "Notes"\n---\n# Notes\n',
      '.drafts': '---\nx-okfpm-repository: "ghcr.io/example/drafts"\n---\n',
    };
    for (const [name, index] of Object.entries(bundles)) {
      mkdirSync(join(outdir, 'knowledge', name), { recursive: true });
      writeFileSync(join(outdir, 'knowledge', name, 'index.md'), index);
    }
    mkdirSync(join(outdir, 'knowledge', 'empty'), { recursive: true });
  }

  private constructor(public readonly files: Record<string, any>) {}

  /**
   * Returns a synthesized file.
   *
   * @param path path of the file, relative to the root
   */
  public file(path: string): any {
    if (!(path in this.files)) {
      throw new Error(`${path} was not synthesized.`);
    }
    return this.files[path];
  }
}
