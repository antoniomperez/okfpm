import { posix } from 'node:path';
import { Component, Task } from 'projen';
import { WorkflowSteps } from 'projen/lib/github';
import { JobPermission } from 'projen/lib/github/workflows-model';
import { NodeProject } from 'projen/lib/javascript';
import { UnifiedRelease } from './unified-release';

/**
 * Options for the {@link KnowledgeBundle} component.
 */
export interface KnowledgeBundleOptions {
  /**
   * The project of the CLI that validates and publishes the bundle.
   */
  readonly cli: NodeProject;

  /**
   * The path of the bundled CLI executable, relative to the CLI project.
   */
  readonly cliExecutable: string;

  /**
   * The release after which the bundle is published, under the version of the release.
   */
  readonly release: UnifiedRelease;

  /**
   * The registry the bundle is published to, such as `ghcr.io`.
   */
  readonly registry: string;

  /**
   * Node.js version used by the publishing job.
   */
  readonly nodeVersion: string;

  /**
   * Directory of the bundle, relative to the root.
   *
   * @default "knowledge"
   */
  readonly directory?: string;
}

/**
 * An OKF bundle written by hand in the repository: every build validates it strictly with the CLI
 * it just built, and every release publishes it with the CLI it just released, under the version
 * of the release, to the repository named by `x-okfpm-repository` in its root `index.md`. The
 * release publishes it only when every concept is human-reviewed (`--require-reviewed`); a build
 * never requires it, so new content can wait for its review.
 */
export class KnowledgeBundle extends Component {
  /**
   * Task that validates the bundle strictly.
   */
  public readonly validateTask: Task;

  /**
   * Directory of the bundle, relative to the root.
   */
  public readonly directory: string;

  /**
   * @param root the root project of the monorepo
   * @param options the bundle options
   */
  public constructor(root: NodeProject, options: KnowledgeBundleOptions) {
    super(root);
    this.directory = options.directory ?? 'knowledge';
    const executable = posix.join(
      posix.relative(root.outdir, options.cli.outdir),
      options.cliExecutable
    );
    this.validateTask = root.addTask('knowledge:validate', {
      description: `Validate the OKF bundle in ${this.directory}/ strictly with the bundled CLI`,
      exec: `node ${executable} validate ${this.directory} --strict`,
    });
    root.postCompileTask.spawn(this.validateTask);

    const cliPackage = options.cli.package.packageName;
    options.release.addFollowUpJob('knowledge', {
      runsOn: ['ubuntu-latest'],
      permissions: {
        contents: JobPermission.READ,
        packages: JobPermission.WRITE,
      },
      steps: [
        WorkflowSteps.checkout({
          with: { ref: UnifiedRelease.TAG_EXPRESSION },
        }),
        {
          name: 'Setup Node.js',
          uses: 'actions/setup-node@v7.2.0',
          with: { 'node-version': options.nodeVersion },
        },
        {
          name: `Publish ${this.directory}/`,
          env: {
            TAG: UnifiedRelease.TAG_EXPRESSION,
            OKFPM_REGISTRY_HOST: options.registry,
            OKFPM_REGISTRY_USERNAME: '${{ github.actor }}',
            OKFPM_REGISTRY_PASSWORD: '${{ secrets.GITHUB_TOKEN }}',
          },
          run: [
            'VERSION="${TAG#v}"',
            `for attempt in 1 2 3 4 5 6 7 8 9 10; do npm view "${cliPackage}@$VERSION" version >/dev/null 2>&1 && break; echo "npm has not served ${cliPackage}@$VERSION yet, retrying in 15s"; sleep 15; done`,
            `npx --yes "${cliPackage}@$VERSION" push ${this.directory} --tag "$VERSION" --strict --require-reviewed`,
          ].join('\n'),
        },
      ],
    });
  }
}
