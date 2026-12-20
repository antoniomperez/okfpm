import { javascript, ReleasableCommits, typescript } from 'projen';
import { GithubCredentials } from 'projen/lib/github';
import { AppPermission } from 'projen/lib/github/workflows-model';
import { TrailingComma, UpgradeDependenciesSchedule } from 'projen/lib/javascript';
import { ReleaseTrigger } from 'projen/lib/release';
const project = new typescript.TypeScriptProject({
  defaultReleaseBranch: 'main',
  license: 'Apache-2.0',
  name: 'okfpm',
  packageManager: javascript.NodePackageManager.PNPM,
  pnpmVersion: '11.9.0',
  projenrcTs: true,
  typescriptVersion: '~5.9.0',
  pnpmOptions: {
    workspaceYamlOptions: {
      // pnpm 11 fails the install on unapproved build scripts.
      // @parcel/watcher (via jest) ships prebuilt binaries, so its script isn't needed.
      allowBuilds: { '@parcel/watcher': false },
    },
  },
  prettier: true,
  prettierOptions: {
    settings: {
      trailingComma: TrailingComma.ES5,
      singleQuote: true,
      bracketSpacing: true,
      semi: true,
    },
  },
  // deps: [],                /* Runtime dependencies of this module. */
  description:
    'CLI package manager for Google OKF bundles: build them into artifacts, publish them to OCI registries and pull them anywhere.',
  // devDeps: [],             /* Build dependencies for this module. */
  packageName: 'okfpm',
  keywords: [
    'okf',
    'google-okf',
    'okf-bundle',
    'package-manager',
    'cli',
    'oci',
    'oci-registry',
    'oci-artifact',
    'oras',
    'bundle',
    'registry',
  ],
  release: true,
  releaseTrigger: ReleaseTrigger.workflowDispatch(),
  releasableCommits: ReleasableCommits.featuresAndFixes(),
  depsUpgrade: true,
  depsUpgradeOptions: {
    workflowOptions: {
      schedule: UpgradeDependenciesSchedule.WEEKLY,
    },
  },
  jestOptions: {
    jestConfig: {
      verbose: true,
    },
  },
  githubOptions: {
    mergify: false,
    projenCredentials: GithubCredentials.fromApp({
      permissions: {
        pullRequests: AppPermission.WRITE,
        contents: AppPermission.WRITE,
      },
    }),
    pullRequestLintOptions: {
      semanticTitleOptions: {
        types: [
          'feat',
          'fix',
          'chore',
          'docs',
          'style',
          'refactor',
          'test',
          'revert',
          'ci',
        ],
      },
    },
  },
});

project.synth();