import { posix } from 'node:path';
import { Component, Task } from 'projen';
import { GithubWorkflow, WorkflowSteps } from 'projen/lib/github';
import { JobPermission, JobStep } from 'projen/lib/github/workflows-model';
import { NodeProject } from 'projen/lib/javascript';
import { AuthoredBundle } from './authored-bundle';
import { UnifiedRelease } from './unified-release';

/**
 * Options for the {@link KnowledgeBundles} component.
 */
export interface KnowledgeBundlesOptions {
  /**
   * The project of the CLI that validates and publishes the bundles.
   */
  readonly cli: NodeProject;

  /**
   * The path of the bundled CLI executable, relative to the CLI project.
   */
  readonly cliExecutable: string;

  /**
   * The release after which the bundles are published, under the version of the release.
   */
  readonly release: UnifiedRelease;

  /**
   * The registry the bundles are published to, such as `ghcr.io`.
   */
  readonly registry: string;

  /**
   * Node.js version used by the workflows.
   */
  readonly nodeVersion: string;

  /**
   * pnpm version used by the review workflow.
   */
  readonly pnpmVersion: string;

  /**
   * Directory that holds the bundles, one subdirectory each, relative to the root.
   *
   * @default "knowledge"
   */
  readonly directory?: string;
}

/**
 * The OKF bundles written by hand in the repository, one per subdirectory of `knowledge/` with
 * an `index.md`. Every build validates each of them strictly with the CLI it just built. Every
 * release publishes, with the CLI it just released and under the version of the release, each
 * bundle that names its repository with `x-okfpm-repository` in its root `index.md`; the others
 * are local only. A bundle is published only when every concept is human-reviewed
 * (`--require-reviewed`). A build never requires a review, so new content can wait for it, but
 * the `knowledge` workflow does on every pull request: a pull request with a concept that no
 * person has reviewed fails that check and, once it is required, cannot be merged.
 */
export class KnowledgeBundles extends Component {
  /**
   * Name of the workflow that checks on every pull request that every concept is reviewed.
   */
  public static readonly WORKFLOW_NAME = 'knowledge';

  /**
   * Task that validates every bundle strictly.
   */
  public readonly validateTask: Task;

  /**
   * Task that validates every bundle strictly and fails for every concept that is not
   * human-reviewed.
   */
  public readonly reviewTask: Task;

  /**
   * The workflow that runs {@link KnowledgeBundles.reviewTask} on every pull request.
   */
  public readonly workflow?: GithubWorkflow;

  /**
   * Directory that holds the bundles, relative to the root.
   */
  public readonly directory: string;

  /**
   * The bundles found when the project was synthesized.
   */
  public readonly bundles: readonly AuthoredBundle[];

  /**
   * @param root the root project of the monorepo
   * @param options the bundle options
   */
  public constructor(root: NodeProject, options: KnowledgeBundlesOptions) {
    super(root);
    this.directory = options.directory ?? 'knowledge';
    this.bundles = AuthoredBundle.discover(root.outdir, this.directory);
    const executable = posix.join(
      posix.relative(root.outdir, options.cli.outdir),
      options.cliExecutable
    );
    this.validateTask = root.addTask('knowledge:validate', {
      description: `Validate every OKF bundle of ${this.directory}/ strictly with the bundled CLI`,
    });
    for (const bundle of this.bundles) {
      this.validateTask.exec(
        `node ${executable} validate ${bundle.directory} --strict`
      );
    }
    root.postCompileTask.spawn(this.validateTask);
    this.reviewTask = root.addTask('knowledge:review', {
      description: `Validate every OKF bundle of ${this.directory}/ strictly and fail for every concept no person has reviewed`,
    });
    for (const bundle of this.bundles) {
      this.reviewTask.exec(
        `node ${executable} validate ${bundle.directory} --strict --require-reviewed`
      );
    }
    this.workflow = this.addReviewWorkflow(root, options);

    const published = this.bundles.filter((bundle) => bundle.published);
    if (published.length === 0) {
      return;
    }
    const cliPackage = options.cli.package.packageName;
    const steps: JobStep[] = [
      WorkflowSteps.checkout({
        with: { ref: UnifiedRelease.TAG_EXPRESSION },
      }),
      {
        name: 'Setup Node.js',
        uses: 'actions/setup-node@v7.2.0',
        with: { 'node-version': options.nodeVersion },
      },
      {
        name: `Wait until npm serves ${cliPackage}`,
        env: { TAG: UnifiedRelease.TAG_EXPRESSION },
        run: [
          'VERSION="${TAG#v}"',
          `${UnifiedRelease.NPM_WAIT_LOOP} npm view "${cliPackage}@$VERSION" version >/dev/null 2>&1 && exit 0; echo "npm has not served ${cliPackage}@$VERSION yet, retrying in ${UnifiedRelease.NPM_WAIT_INTERVAL_SECONDS}s"; sleep ${UnifiedRelease.NPM_WAIT_INTERVAL_SECONDS}; done`,
          'exit 1',
        ].join('\n'),
      },
      ...published.map((bundle) => ({
        name: `Publish ${bundle.directory}/`,
        env: {
          TAG: UnifiedRelease.TAG_EXPRESSION,
          OKFPM_REGISTRY_HOST: options.registry,
          OKFPM_REGISTRY_USERNAME: '${{ github.actor }}',
          OKFPM_REGISTRY_PASSWORD: '${{ secrets.GITHUB_TOKEN }}',
        },
        run: [
          'VERSION="${TAG#v}"',
          `npx --yes "${cliPackage}@$VERSION" push ${bundle.directory} --tag "$VERSION" --strict --require-reviewed`,
        ].join('\n'),
      })),
    ];
    options.release.addFollowUpJob('knowledge', {
      runsOn: ['ubuntu-latest'],
      permissions: {
        contents: JobPermission.READ,
        packages: JobPermission.WRITE,
      },
      steps,
    });
  }

  private addReviewWorkflow(
    root: NodeProject,
    options: KnowledgeBundlesOptions
  ): GithubWorkflow | undefined {
    if (!root.github) {
      return undefined;
    }
    const workflow = new GithubWorkflow(
      root.github,
      KnowledgeBundles.WORKFLOW_NAME
    );
    workflow.on({
      pullRequest: {},
      push: { branches: ['main'] },
      workflowDispatch: {},
    });
    workflow.addJob('review', {
      name: 'Every concept is reviewed',
      runsOn: ['ubuntu-latest'],
      permissions: { contents: JobPermission.READ },
      env: { CI: 'true' },
      steps: [
        WorkflowSteps.checkout(),
        {
          name: 'Setup pnpm',
          uses: 'pnpm/action-setup@v6.1.1',
          with: { version: options.pnpmVersion },
        },
        {
          name: 'Setup Node.js',
          uses: 'actions/setup-node@v7.2.0',
          with: { 'node-version': options.nodeVersion },
        },
        { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
        {
          name: 'Bundle the CLI',
          workingDirectory: posix.relative(root.outdir, options.cli.outdir),
          run: 'pnpm exec projen bundle',
        },
        {
          name: `Check every bundle of ${this.directory}/`,
          run: `pnpm exec projen ${this.reviewTask.name}`,
        },
      ],
    });
    return workflow;
  }
}
