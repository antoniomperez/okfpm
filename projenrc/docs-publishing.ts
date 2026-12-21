import { posix } from 'node:path';
import { Component } from 'projen';
import { GithubWorkflow, WorkflowSteps } from 'projen/lib/github';
import { Job, JobPermission } from 'projen/lib/github/workflows-model';
import { NodeProject } from 'projen/lib/javascript';
import { StarlightDocsProject } from './starlight-docs-project';
import { UnifiedRelease } from './unified-release';

/**
 * Options for the {@link DocsPublishing} component.
 */
export interface DocsPublishingOptions {
  /**
   * The documentation site to publish.
   */
  readonly docs: StarlightDocsProject;

  /**
   * The project of the CLI, whose bundled executable the command reference is generated from.
   */
  readonly cli: NodeProject;

  /**
   * The release after which the documentation of its tag is published.
   */
  readonly release: UnifiedRelease;

  /**
   * Node.js version used by the workflows.
   */
  readonly nodeVersion: string;

  /**
   * pnpm version used by the workflows.
   */
  readonly pnpmVersion: string;
}

/**
 * Publishes the documentation of the latest release to GitHub Pages. The site has no versions:
 * a job of the release workflow builds the documentation of the new tag and deploys it with
 * the GitHub Pages actions, replacing the previous one, and the release notes page links to
 * the changelog of every release. The `docs` workflow publishes the documentation of any tag
 * or branch on demand.
 */
export class DocsPublishing extends Component {
  /**
   * Name of the workflow that publishes the documentation on demand.
   */
  public static readonly WORKFLOW_NAME = 'docs';

  /**
   * Name of the GitHub environment of the deployments.
   */
  public static readonly ENVIRONMENT = 'github-pages';

  /**
   * The workflow that publishes the documentation on demand.
   */
  public readonly workflow?: GithubWorkflow;

  private readonly options: DocsPublishingOptions;

  /**
   * @param root the root project of the monorepo
   * @param options the publishing options
   */
  public constructor(root: NodeProject, options: DocsPublishingOptions) {
    super(root);
    this.options = options;
    options.release.addFollowUpJob(
      'docs',
      this.job(UnifiedRelease.TAG_EXPRESSION)
    );
    if (root.github) {
      this.workflow = new GithubWorkflow(
        root.github,
        DocsPublishing.WORKFLOW_NAME
      );
      this.workflow.on({
        workflowDispatch: {
          inputs: {
            ref: {
              description:
                'Tag or branch whose documentation to publish, usually the latest release tag such as v1.3.0',
              required: true,
              type: 'string',
            },
          },
        },
      });
      this.workflow.addJob('docs', this.job('${{ inputs.ref }}'));
    }
  }

  private job(ref: string): Job {
    const docs = posix.relative(this.project.outdir, this.options.docs.outdir);
    const cli = posix.relative(this.project.outdir, this.options.cli.outdir);
    return {
      runsOn: ['ubuntu-latest'],
      permissions: {
        contents: JobPermission.READ,
        pages: JobPermission.WRITE,
        idToken: JobPermission.WRITE,
      },
      environment: {
        name: DocsPublishing.ENVIRONMENT,
        url: '${{ steps.deployment.outputs.page_url }}',
      },
      concurrency: 'docs-pages',
      env: { CI: 'true' },
      steps: [
        WorkflowSteps.checkout({ with: { ref, fetchDepth: 0 } }),
        {
          name: 'Setup pnpm',
          uses: 'pnpm/action-setup@v6.1.1',
          with: { version: this.options.pnpmVersion },
        },
        {
          name: 'Setup Node.js',
          uses: 'actions/setup-node@v7.2.0',
          with: { 'node-version': this.options.nodeVersion },
        },
        { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
        {
          name: 'Bundle the CLI',
          workingDirectory: cli,
          run: 'pnpm exec projen bundle',
        },
        {
          name: 'Build the documentation',
          workingDirectory: docs,
          run: 'pnpm exec projen compile && pnpm exec projen post-compile',
        },
        {
          name: 'Configure GitHub Pages',
          uses: 'actions/configure-pages@v6.0.0',
        },
        {
          name: 'Upload the site',
          uses: 'actions/upload-pages-artifact@v5.0.1',
          with: {
            path: posix.join(docs, StarlightDocsProject.OUTPUT_DIRECTORY),
          },
        },
        {
          id: 'deployment',
          name: 'Deploy to GitHub Pages',
          uses: 'actions/deploy-pages@v5.0.1',
        },
      ],
    };
  }
}
