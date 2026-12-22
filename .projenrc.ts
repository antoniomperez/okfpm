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
} from './projenrc';

const repository = 'https://github.com/antoniomperez/okfpm';
const owner = {
  name: 'antoniomperez',
  url: 'https://github.com/antoniomperez',
};
const version = ReleaseVersion.fromFile();
const site = 'https://antoniomperez.github.io';
const basePath = '/okfpm';
const documentation = `${site}${basePath}/`;

const root = new OkfpmRootProject({
  repository,
  workspacePackages: ['packages/*', 'docs'],
});
const cli = new OkfpmCliProject({
  parent: root,
  version,
  repository,
  homepage: documentation,
});

const plugin = new ClaudePlugin(root, {
  name: 'okfpm',
  description:
    'Install, verify and publish Open Knowledge Format (OKF) bundles from Claude Code with the okfpm CLI.',
  version,
  author: owner,
  homepage: documentation,
  repository,
  license: 'Apache-2.0',
  keywords: ['okf', 'open-knowledge-format', 'okfpm', 'knowledge', 'oci'],
  category: 'productivity',
  dependencies: [{ name: 'okf', marketplace: 'open-knowledge-format' }],
  npmDependencies: { okfpm: version.value },
});

const marketplace = new ClaudeMarketplace(root, {
  name: 'okfpm',
  description: 'Claude Code plugins for the okfpm OKF package manager.',
  version,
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
  cliPackageName: cli.package.packageName,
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
  hooks.hook('session-start', { matcher: 'startup|resume', timeout: 120 })
);
plugin.addHook('Stop', hooks.hook('stop', { timeout: 60 }));
plugin.addMod({ module: './okfpm-mod.tsx', types: './types/index.d.ts' });
new ClaudePluginValidation(root, {
  marketplace,
  nodeVersion: CodeStyle.WORKFLOW_NODE_VERSION,
});
plugin.addLocalPackageTask({
  taskName: 'plugin:link',
  buildCommand: `pnpm --filter ${cli.package.packageName} run ${e2e.prepareTask.name}`,
  tarball: `packages/cli/dist/js/${cli.package.packageName}-${version.value}.tgz`,
});

const docs = new StarlightDocsProject({
  parent: root,
  cli,
  cliExecutable: cli.cliBundle,
  title: 'okfpm',
  description:
    'okfpm is a package manager for Open Knowledge Format (OKF) bundles: validate, publish and install knowledge as OCI artifacts.',
  site,
  basePath,
  repository,
  minNodeVersion: CodeStyle.DOCS_MIN_NODE_VERSION,
  cloudflareWebAnalyticsToken: '762b516abdad47f6a6effa7822eb7b1d',
  sidebar: [
    { label: 'Getting started', directory: 'getting-started' },
    { label: 'Guides', directory: 'guides' },
    { label: 'Reference', directory: 'reference' },
    { label: 'Concepts', directory: 'concepts' },
    { label: 'Releases', directory: 'releases' },
  ],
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

root.synth();
