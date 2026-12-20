import { posix } from 'node:path';
import { Component } from 'projen';
import { GithubWorkflow, WorkflowSteps } from 'projen/lib/github';
import { JobPermission } from 'projen/lib/github/workflows-model';
import { NodeProject } from 'projen/lib/javascript';
import { Vitest } from './vitest';

/**
 * Options for the {@link IntegrationTests} component.
 */
export interface IntegrationTestsOptions {
  /**
   * The project whose integration tests run against the registry.
   */
  readonly project: NodeProject;

  /**
   * pnpm version used by the workflow.
   */
  readonly pnpmVersion: string;

  /**
   * Node.js version used by the workflow.
   *
   * @default "22"
   */
  readonly nodeVersion?: string;

  /**
   * Container image of the OCI registry.
   *
   * @default "registry:2"
   */
  readonly registryImage?: string;

  /**
   * Port the registry listens on.
   *
   * @default 5050
   */
  readonly registryPort?: number;
}

/**
 * Runs the integration tests of a project against a real OCI registry.
 *
 * It enables the `test:integration` task of the project, also runnable from the root, adds
 * `registry:start` and `registry:stop` tasks that run the registry locally with Docker,
 * and an `integration` workflow that starts the registry the same way on every pull request
 * and push to the default branch.
 */
export class IntegrationTests extends Component {
  /**
   * Environment variable that tells the tests where the registry is.
   */
  public static readonly REGISTRY_VARIABLE = 'OKFPM_TEST_REGISTRY';

  private static readonly CONTAINER_NAME = 'okfpm-test-registry';

  /**
   * The generated workflow.
   */
  public readonly workflow?: GithubWorkflow;

  /**
   * @param root the root project of the monorepo
   * @param options the component options
   */
  public constructor(root: NodeProject, options: IntegrationTestsOptions) {
    super(root);
    const image = options.registryImage ?? 'registry:2';
    const port = options.registryPort ?? 5050;
    const project = options.project;
    const vitest = Vitest.of(project);
    if (!vitest) {
      throw new Error(
        `${project.name} must use the Vitest component to run integration tests.`
      );
    }

    const integrationTask = vitest.enableIntegrationTests();
    if (root !== project && !root.tasks.tryFind(integrationTask.name)) {
      root.addTask(integrationTask.name, {
        description: `Run the integration tests of ${project.package.packageName}`,
        exec: `pnpm --filter ${project.package.packageName} run ${integrationTask.name}`,
        receiveArgs: true,
      });
    }

    project.addTask('registry:start', {
      description: 'Start a local OCI registry for the integration tests',
      exec: `docker run --detach --rm --publish ${port}:5000 --name ${IntegrationTests.CONTAINER_NAME} ${image}`,
    });
    project.addTask('registry:stop', {
      description: 'Stop the local OCI registry',
      exec: `docker stop ${IntegrationTests.CONTAINER_NAME}`,
    });

    if (!root.github) {
      return;
    }
    const directory = posix.relative(root.outdir, project.outdir);
    this.workflow = new GithubWorkflow(root.github, 'integration');
    this.workflow.on({
      pullRequest: {},
      push: { branches: ['main'] },
      workflowDispatch: {},
    });
    this.workflow.addJob('integration', {
      runsOn: ['ubuntu-latest'],
      permissions: { contents: JobPermission.READ },
      env: {
        CI: 'true',
        [IntegrationTests.REGISTRY_VARIABLE]: `localhost:${port}`,
      },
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
          with: { 'node-version': options.nodeVersion ?? '22' },
        },
        { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
        {
          name: 'Start registry',
          run: 'pnpm exec projen registry:start',
          workingDirectory: directory,
        },
        {
          name: 'Bundle',
          run: 'pnpm exec projen bundle',
          workingDirectory: directory,
        },
        {
          name: 'Integration tests',
          run: `pnpm exec projen ${integrationTask.name}`,
          workingDirectory: directory,
        },
      ],
    });
  }
}
