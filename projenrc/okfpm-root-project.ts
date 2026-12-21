import { javascript, typescript } from 'projen';
import { GithubCredentials, PullRequestLintTrigger } from 'projen/lib/github';
import { AppPermission } from 'projen/lib/github/workflows-model';
import { UpgradeDependenciesSchedule } from 'projen/lib/javascript';
import { CodeStyle } from './code-style';
import { Vitest } from './vitest';

/**
 * Options for the {@link OkfpmRootProject}.
 */
export interface OkfpmRootProjectOptions {
  /**
   * Source repository URL.
   */
  readonly repository: string;

  /**
   * Glob patterns of the workspace packages managed by pnpm.
   *
   * @default ["packages/*"]
   */
  readonly workspacePackages?: string[];
}

/**
 * The private root of the okfpm monorepo.
 *
 * It owns the pnpm workspace, the shared tooling, the projen components in `projenrc/`
 * and the GitHub workflows. Its build type-checks and tests the components and then
 * builds every workspace package in order.
 */
export class OkfpmRootProject extends typescript.TypeScriptProject {
  /**
   * Credentials of the GitHub App used by the workflows that push to the repository.
   */
  public readonly credentials: GithubCredentials;

  /**
   * The Vitest component that tests the projen components.
   */
  public readonly vitest: Vitest;

  /**
   * @param options the project options
   */
  public constructor(options: OkfpmRootProjectOptions) {
    const credentials = GithubCredentials.fromApp({
      permissions: {
        pullRequests: AppPermission.WRITE,
        contents: AppPermission.WRITE,
      },
    });
    super({
      name: 'okfpm-monorepo',
      description:
        'Monorepo of the okfpm CLI and its Claude Code plugin marketplace.',
      license: 'Apache-2.0',
      repository: options.repository,
      defaultReleaseBranch: 'main',
      packageManager: javascript.NodePackageManager.PNPM,
      pnpmVersion: CodeStyle.PNPM_VERSION,
      typescriptVersion: CodeStyle.TYPESCRIPT_VERSION,
      minNodeVersion: CodeStyle.MIN_NODE_VERSION,
      workflowNodeVersion: CodeStyle.WORKFLOW_NODE_VERSION,
      projenrcTs: true,
      srcdir: 'projenrc',
      sampleCode: false,
      release: false,
      jest: false,
      typecheckTests: true,
      prettier: true,
      prettierOptions: CodeStyle.prettierOptions,
      devDeps: ['yaml@^2'],
      pnpmOptions: {
        workspaceYamlOptions: {
          packages: options.workspacePackages ?? ['packages/*'],
          allowBuilds: { '@parcel/watcher': false, esbuild: true },
        },
      },
      tsconfig: {
        compilerOptions: {
          types: ['node'],
        },
      },
      depsUpgrade: true,
      depsUpgradeOptions: {
        workflowOptions: {
          schedule: UpgradeDependenciesSchedule.WEEKLY,
        },
      },
      githubOptions: {
        mergify: false,
        projenCredentials: credentials,
        pullRequestLintOptions: {
          trigger: PullRequestLintTrigger.PULL_REQUEST,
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
    this.credentials = credentials;
    this.package.addField('private', true);

    this.compileTask.reset();
    this.compileTask.exec('tsc --noEmit', {
      name: 'Type-check the projen components',
    });
    this.packageTask.reset();

    this.postCompileTask.exec(
      'pnpm --recursive --workspace-concurrency=1 run build',
      {
        name: 'Build every workspace package',
      }
    );

    this.vitest = new Vitest(this, {
      sourceDirectory: 'projenrc',
      include: ['test/**/*.test.ts'],
    });
  }
}
