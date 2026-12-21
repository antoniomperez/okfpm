import { posix } from 'node:path';
import { Component, Task } from 'projen';
import { WorkflowSteps } from 'projen/lib/github';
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
   * Node.js version used by the publishing job.
   */
  readonly nodeVersion: string;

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
 * (`--require-reviewed`); a build never requires it, so new content can wait for its review.
 */
export class KnowledgeBundles extends Component {
  /**
   * Task that validates every bundle strictly.
   */
  public readonly validateTask: Task;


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
          `for attempt in 1 2 3 4 5 6 7 8 9 10; do npm view "${cliPackage}@$VERSION" version >/dev/null 2>&1 && exit 0; echo "npm has not served ${cliPackage}@$VERSION yet, retrying in 15s"; sleep 15; done`,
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
}
