import { posix } from 'node:path';
import { Component } from 'projen';
import { GithubWorkflow, WorkflowSteps } from 'projen/lib/github';
import { Job, JobPermission, JobStep } from 'projen/lib/github/workflows-model';
import { NodeProject } from 'projen/lib/javascript';
import { StarlightDocsProject } from './starlight-docs-project';
import { UnifiedRelease } from './unified-release';

/**
 * Options for the {@link VersionedDocsPublishing} component.
 */
export interface VersionedDocsPublishingOptions {
  /**
   * The documentation site to publish.
   */
  readonly docs: StarlightDocsProject;

  /**
   * The release that publishes a version of the documentation after every release.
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

  /**
   * Branch GitHub Pages serves the site from.
   *
   * @default "gh-pages"
   */
  readonly pagesBranch?: string;
}

/**
 * Publishes the documentation one version at a time, as `mike` does for MkDocs: every release
 * builds the documentation of its tag into a `<major>.<minor>/` directory of the `gh-pages`
 * branch, which GitHub Pages serves, and the newest version also into `latest/`. The other
 * versions are never touched.
 *
 * A job of the release workflow publishes the version of each release, and the `docs` workflow
 * publishes the version of any tag on demand.
 */
export class VersionedDocsPublishing extends Component {
  /**
   * Name of the workflow that publishes the documentation of a tag on demand.
   */
  public static readonly WORKFLOW_NAME = 'docs';

  /**
   * Directory of the `gh-pages` worktree in the workflow checkout.
   */
  public static readonly PAGES_DIRECTORY = '.gh-pages';

  /**
   * The workflow that publishes the documentation of a tag on demand.
   */
  public readonly workflow?: GithubWorkflow;

  private readonly docs: StarlightDocsProject;
  private readonly pagesBranch: string;
  private readonly nodeVersion: string;
  private readonly pnpmVersion: string;

  /**
   * @param root the root project of the monorepo
   * @param options the publishing options
   */
  public constructor(
    root: NodeProject,
    options: VersionedDocsPublishingOptions
  ) {
    super(root);
    this.docs = options.docs;
    this.pagesBranch = options.pagesBranch ?? 'gh-pages';
    this.nodeVersion = options.nodeVersion;
    this.pnpmVersion = options.pnpmVersion;

    options.release.addFollowUpJob(
      'docs',
      this.job(UnifiedRelease.TAG_EXPRESSION)
    );

    if (root.github) {
      this.workflow = new GithubWorkflow(
        root.github,
        VersionedDocsPublishing.WORKFLOW_NAME
      );
      this.workflow.on({
        workflowDispatch: {
          inputs: {
            tag: {
              description:
                'Release tag whose documentation to publish, such as v1.3.0',
              required: true,
              type: 'string',
            },
          },
        },
      });
      this.workflow.addJob('docs', this.job('${{ inputs.tag }}'));
    }
  }

  private job(tag: string): Job {
    const directory = posix.relative(this.project.outdir, this.docs.outdir);
    const pages = VersionedDocsPublishing.PAGES_DIRECTORY;
    const steps: JobStep[] = [
      WorkflowSteps.checkout({ with: { ref: tag, fetchDepth: 0 } }),
      WorkflowSteps.setupGitIdentity({
        gitIdentity: {
          name: 'github-actions[bot]',
          email: '41898282+github-actions[bot]@users.noreply.github.com',
        },
      }),
      {
        name: 'Setup pnpm',
        uses: 'pnpm/action-setup@v6.1.1',
        with: { version: this.pnpmVersion },
      },
      {
        name: 'Setup Node.js',
        uses: 'actions/setup-node@v7.2.0',
        with: { 'node-version': this.nodeVersion },
      },
      { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
      {
        name: `Check out ${this.pagesBranch}`,
        run: [
          `if git ls-remote --exit-code --heads origin ${this.pagesBranch} > /dev/null; then`,
          `  git fetch origin ${this.pagesBranch}`,
          `  git worktree add ${pages} ${this.pagesBranch}`,
          'else',
          `  git worktree add --orphan -b ${this.pagesBranch} ${pages}`,
          'fi',
        ].join('\n'),
      },
      {
        name: 'Build the documentation tools',
        workingDirectory: directory,
        run: 'pnpm exec projen compile',
      },
      {
        name: 'Build and place the documentation',
        workingDirectory: directory,
        env: { OKFPM_PAGES_DIRECTORY: `\${{ github.workspace }}/${pages}` },
        run: `pnpm exec projen ${this.docs.publishVersionTask.name}`,
      },
      {
        name: `Push ${this.pagesBranch}`,
        env: { TAG: tag },
        run: [
          `git -C ${pages} add --all`,
          `if git -C ${pages} diff --cached --quiet; then echo "The documentation of $TAG is already published"; exit 0; fi`,
          `git -C ${pages} commit --message "docs: publish $TAG"`,
          `git -C ${pages} push origin ${this.pagesBranch}`,
        ].join('\n'),
      },
    ];
    return {
      runsOn: ['ubuntu-latest'],
      permissions: { contents: JobPermission.WRITE },
      concurrency: 'docs-pages',
      env: { CI: 'true' },
      steps,
    };
  }
}
