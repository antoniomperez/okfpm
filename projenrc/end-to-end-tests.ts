import { posix } from 'node:path';
import { Component, Task } from 'projen';
import { GithubWorkflow, WorkflowSteps } from 'projen/lib/github';
import { JobPermission } from 'projen/lib/github/workflows-model';
import { NodeProject } from 'projen/lib/javascript';
import { Vitest } from './vitest';

/**
 * Options for the {@link EndToEndTests} component.
 */
export interface EndToEndTestsOptions {
  /**
   * The project whose package is installed and run by the end-to-end tests.
   */
  readonly project: NodeProject;

  /**
   * pnpm version used to install and build the workspace.
   */
  readonly pnpmVersion: string;

  /**
   * Node.js version used to install and build the workspace, which must satisfy pnpm.
   *
   * @default "22"
   */
  readonly buildNodeVersion?: string;

  /**
   * Node.js versions the end-to-end tests run on: the oldest one the package supports and the newest ones.
   */
  readonly nodeVersions: string[];
}

/**
 * Runs the end-to-end tests of a package: they install the tarball the release publishes into
 * throwaway consumer repositories and drive the installed executable.
 *
 * It adds a `test:e2e:prepare` task that builds that tarball the way the release does (compile,
 * then the `package` task) without running the other tests, enables the `test:e2e` task of the
 * project, which runs `test:e2e:prepare` first and is also runnable from the root, and adds an `e2e` workflow that installs and
 * bundles the workspace once with a Node.js that pnpm supports, then runs Vitest directly on
 * every supported Node.js version, since projen tasks need pnpm to resolve their `PATH`. The
 * workflow writes a job summary of the results and uploads the JUnit report and the failing
 * consumer repositories as artifacts.
 */
export class EndToEndTests extends Component {
  /**
   * Directory, inside the reports directory, where failing consumer repositories are copied.
   */
  public static readonly PRESERVED_DIRECTORY = 'e2e';

  /**
   * Task that builds the release tarball the end-to-end tests install.
   */
  public readonly prepareTask: Task;

  /**
   * The generated workflow.
   */
  public readonly workflow?: GithubWorkflow;

  /**
   * @param root the root project of the monorepo
   * @param options the component options
   */
  public constructor(root: NodeProject, options: EndToEndTestsOptions) {
    super(root);
    const project = options.project;
    const vitest = Vitest.of(project);
    if (!vitest) {
      throw new Error(
        `${project.name} must use the Vitest component to run end-to-end tests.`
      );
    }
    const e2eTask = vitest.enableEndToEndTests();
    this.prepareTask = project.addTask(`${e2eTask.name}:prepare`, {
      description: 'Build the release tarball the end-to-end tests install',
    });
    for (const step of ['pre-compile', 'compile', 'post-compile', 'package']) {
      this.prepareTask.spawn(project.tasks.tryFind(step)!);
    }
    e2eTask.prependSpawn(this.prepareTask);
    if (root !== project && !root.tasks.tryFind(e2eTask.name)) {
      root.addTask(e2eTask.name, {
        description: `Run the end-to-end tests of ${project.package.packageName}`,
        exec: `pnpm --filter ${project.package.packageName} run ${e2eTask.name}`,
        receiveArgs: true,
      });
    }

    if (!root.github) {
      return;
    }
    const directory = posix.relative(root.outdir, project.outdir);
    this.workflow = new GithubWorkflow(root.github, 'e2e');
    this.workflow.on({
      pullRequest: {},
      push: { branches: ['main'] },
      workflowDispatch: {},
    });
    this.workflow.addJob('e2e', {
      name: 'e2e (Node.js ${{ matrix.node }})',
      runsOn: ['ubuntu-latest'],
      permissions: { contents: JobPermission.READ },
      strategy: {
        failFast: false,
        matrix: { domain: { node: options.nodeVersions } },
      },
      env: { CI: 'true' },
      steps: [
        WorkflowSteps.checkout(),
        {
          name: 'Setup pnpm',
          uses: 'pnpm/action-setup@v6.1.1',
          with: { version: options.pnpmVersion },
        },
        {
          name: 'Setup Node.js for the build',
          uses: 'actions/setup-node@v7.2.0',
          with: { 'node-version': options.buildNodeVersion ?? '22' },
        },
        { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
        {
          name: 'Build the release tarball',
          run: `pnpm exec projen ${this.prepareTask.name}`,
          workingDirectory: directory,
        },
        {
          name: 'Setup Node.js ${{ matrix.node }}',
          uses: 'actions/setup-node@v7.2.0',
          with: { 'node-version': '${{ matrix.node }}' },
        },
        {
          name: 'End-to-end tests',
          run: `node_modules/.bin/${vitest.e2eCommand} --reporter=github-actions`,
          workingDirectory: directory,
        },
        WorkflowSteps.uploadArtifact({
          name: 'Upload test reports',
          if: 'always()',
          with: {
            name: 'e2e-reports-node-${{ matrix.node }}',
            path: posix.join(directory, Vitest.REPORTS_DIRECTORY),
            ifNoFilesFound: 'ignore',
          },
        }),
      ],
    });
  }
}
