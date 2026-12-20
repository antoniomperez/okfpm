import {
  ClaudeMarketplace,
  ClaudePlugin,
  CodeStyle,
  EndToEndTests,
  IntegrationTests,
  OkfpmCliProject,
  OkfpmRootProject,
  ReleaseVersion,
  UnifiedRelease,
} from './projenrc';

const repository = 'https://github.com/antoniomperez/okfpm';
const owner = {
  name: 'antoniomperez',
  url: 'https://github.com/antoniomperez',
};
const version = ReleaseVersion.fromFile();

const root = new OkfpmRootProject({ repository });
const cli = new OkfpmCliProject({ parent: root, version, repository });

const plugin = new ClaudePlugin(root, {
  name: 'okfpm',
  description:
    'Install, verify and publish Open Knowledge Format (OKF) bundles from Claude Code with the okfpm CLI.',
  version,
  author: owner,
  homepage: repository,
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

new UnifiedRelease(root, {
  packages: [cli],
  plugins: [plugin],
  credentials: root.credentials,
  pnpmVersion: CodeStyle.PNPM_VERSION,
});

new IntegrationTests(root, {
  project: cli,
  pnpmVersion: CodeStyle.PNPM_VERSION,
});

new EndToEndTests(root, {
  project: cli,
  pnpmVersion: CodeStyle.PNPM_VERSION,
  buildNodeVersion: CodeStyle.WORKFLOW_NODE_VERSION,
  nodeVersions: [CodeStyle.MIN_NODE_VERSION, '24'],
});

root.synth();
