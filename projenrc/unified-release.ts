import { posix } from 'node:path';
import { Component, ReleasableCommits, Task, TaskShell, Version } from 'projen';
import {
  GithubCredentials,
  GithubWorkflow,
  WorkflowSteps,
} from 'projen/lib/github';
import { Job, JobPermission, JobStep } from 'projen/lib/github/workflows-model';
import { NodeProject } from 'projen/lib/javascript';
import { ClaudePlugin } from './claude-plugin';
import { ReleaseVersion } from './release-version';

/**
 * Options for the {@link UnifiedRelease} component.
 */
export interface UnifiedReleaseOptions {
  /**
   * npm packages published by every release.
   */
  readonly packages: NodeProject[];

  /**
   * Claude Code plugins whose npm dependencies are locked with a shrinkwrap after publishing.
   */
  readonly plugins?: ClaudePlugin[];

  /**
   * Credentials used to push the release commit and tag and to create the GitHub release.
   */
  readonly credentials: GithubCredentials;

  /**
   * Branch the release commit is pushed to.
   *
   * @default "main"
   */
  readonly branch?: string;

  /**
   * Commits that trigger a new version.
   *
   * @default ReleasableCommits.featuresAndFixes()
   */
  readonly releasableCommits?: ReleasableCommits;

  /**
   * Node.js version used by the release workflow.
   *
   * @default "22"
   */
  readonly nodeVersion?: string;

  /**
   * pnpm version used by the release workflow.
   */
  readonly pnpmVersion: string;

  /**
   * Name of the committed version file.
   *
   * @default ReleaseVersion.FILE_NAME
   */
  readonly versionFile?: string;

  /**
   * The only major version released: the first release starts at `<major>.0.0` and a bump to
   * another major version fails.
   *
   * @default - any major version, starting at 0.0.0
   */
  readonly majorVersion?: number;

  /**
   * Pre-release identifier of every version, such as `rc`: the first release is
   * `<major>.0.0-rc.0` and each release increments the number. Remove it to release the
   * stable version. A pre-release is published to the npm dist-tag
   * {@link UnifiedRelease.PRERELEASE_DIST_TAG} and as a GitHub pre-release.
   *
   * @default - stable releases
   */
  readonly prerelease?: string;
}

/**
 * Releases every package and plugin of the repository with a single shared version.
 *
 * One manually triggered job bumps the version, writes it to the committed version file,
 * synthesizes and builds the whole workspace, publishes the npm packages with trusted publishing
 * and provenance, locks the npm dependencies of the plugins, commits the result to the release
 * branch, tags it and creates the GitHub release. Every publishing step is idempotent, so a failed
 * run can be run again.
 */
export class UnifiedRelease extends Component {
  /**
   * Name of the generated workflow.
   */
  public static readonly WORKFLOW_NAME = 'release';

  /**
   * Directory where the bump writes the version, tag and changelog.
   */
  public static readonly ARTIFACTS_DIRECTORY = 'dist';

  /**
   * Id of the job that releases.
   */
  public static readonly JOB_ID = 'release';

  /**
   * npm dist-tag of pre-release versions, so that `npm install` keeps installing the latest
   * stable version.
   */
  public static readonly PRERELEASE_DIST_TAG = 'next';

  /**
   * Seconds between two checks that npm serves a version it has just published.
   */
  public static readonly NPM_WAIT_INTERVAL_SECONDS = 15;

  /**
   * Checks that npm serves a version it has just published, about ten minutes in all: npm can
   * take several minutes to process a new version.
   */
  public static readonly NPM_WAIT_ATTEMPTS = 40;

  /**
   * Shell loop header over every check that npm serves a new version.
   */
  public static readonly NPM_WAIT_LOOP = `for attempt in $(seq 1 ${UnifiedRelease.NPM_WAIT_ATTEMPTS}); do`;

  /**
   * Expression of the tag the release created, for the steps of a follow-up job.
   */
  public static readonly TAG_EXPRESSION = `\${{ needs.${UnifiedRelease.JOB_ID}.outputs.tag }}`;

  /**
   * The version component that computes the next version.
   */
  public readonly version: Version;

  /**
   * Task that writes the bumped version to the version file and synthesizes the workspace.
   */
  public readonly syncVersionTask: Task;

  /**
   * Task that publishes every npm package that is not published yet.
   */
  public readonly publishTask: Task;

  /**
   * Task that locks the npm dependencies of every plugin.
   */
  public readonly shrinkwrapTask: Task;

  /**
   * The generated release workflow.
   */
  public readonly workflow?: GithubWorkflow;

  private readonly root: NodeProject;
  private readonly branch: string;
  private readonly versionFile: string;

  /**
   * @param root the root project of the monorepo
   * @param options the release options
   */
  public constructor(root: NodeProject, options: UnifiedReleaseOptions) {
    super(root);
    this.root = root;
    this.branch = options.branch ?? 'main';
    this.versionFile = options.versionFile ?? ReleaseVersion.FILE_NAME;

    this.version = new Version(root, {
      versionInputFile: 'package.json',
      artifactsDirectory: UnifiedRelease.ARTIFACTS_DIRECTORY,
      releasableCommits:
        options.releasableCommits ?? ReleasableCommits.featuresAndFixes(),
    });
    const bumpEnvironment = this.version.envForBranch({
      majorVersion: options.majorVersion,
      prerelease: options.prerelease,
    });
    for (const [name, value] of Object.entries(bumpEnvironment)) {
      this.version.bumpTask.env(name, value);
    }

    this.syncVersionTask = this.addSyncVersionTask();
    this.publishTask = this.addPublishTask(options.packages);
    this.shrinkwrapTask = this.addShrinkwrapTask(options.plugins ?? []);

    if (root.github) {
      this.workflow = this.addWorkflow(
        root,
        options.credentials,
        options.nodeVersion ?? '22',
        options.pnpmVersion
      );
    }
  }

  /**
   * Adds a job to the release workflow that runs once a release was published, never on a dry run
   * or when there was nothing to release. Its steps read the new tag from
   * {@link UnifiedRelease.TAG_EXPRESSION}.
   *
   * @param id the id of the job
   * @param job the job
   */
  public addFollowUpJob(id: string, job: Job): void {
    this.workflow?.addJob(id, {
      ...job,
      needs: [UnifiedRelease.JOB_ID, ...(job.needs ?? [])],
      if: `needs.${UnifiedRelease.JOB_ID}.outputs.published == 'true'`,
    });
  }

  private get versionFilePath(): string {
    return posix.join(
      UnifiedRelease.ARTIFACTS_DIRECTORY,
      this.version.versionFileName
    );
  }

  private get releaseTagFilePath(): string {
    return posix.join(
      UnifiedRelease.ARTIFACTS_DIRECTORY,
      this.version.releaseTagFileName
    );
  }

  private get changelogFilePath(): string {
    return posix.join(
      UnifiedRelease.ARTIFACTS_DIRECTORY,
      this.version.changelogFileName
    );
  }

  private addSyncVersionTask(): Task {
    const task = this.root.addTask('release:sync-version', {
      description: `Write the bumped version to ${this.versionFile} and synthesize the workspace`,
    });
    task.exec(
      `node -e "const fs = require('node:fs'); const version = fs.readFileSync('${this.versionFilePath}', 'utf8').trim(); fs.writeFileSync('${this.versionFile}', JSON.stringify({ version }, undefined, 2) + '\\n');"`
    );
    task.spawn(this.version.unbumpTask);
    task.spawn(this.root.defaultTask!);
    return task;
  }

  private addPublishTask(packages: NodeProject[]): Task {
    const task = this.root.addTask('release:publish', {
      description:
        'Publish every npm package of the release that is not published yet',
      env: { VERSION: `$(cat ${this.versionFilePath})` },
      shell: TaskShell.bash(),
    });
    for (const pkg of packages) {
      const directory = posix.relative(this.root.outdir, pkg.outdir);
      const name = pkg.package.packageName;
      const tarball = posix.join(
        directory,
        pkg.artifactsJavascriptDirectory,
        `${name.replace(/^@/, '').replace('/', '-')}-$VERSION.tgz`
      );
      task.exec(
        `if npm view "${name}@$VERSION" version > /dev/null 2>&1; then echo "${name}@$VERSION is already published"; else case "$VERSION" in *-*) DIST_TAG=${UnifiedRelease.PRERELEASE_DIST_TAG} ;; *) DIST_TAG=latest ;; esac; npm publish "${tarball}" --provenance --access public --tag "$DIST_TAG"; fi`,
        { name: `Publish ${name}` }
      );
    }
    return task;
  }

  private addShrinkwrapTask(plugins: ClaudePlugin[]): Task {
    const task = this.root.addTask('release:shrinkwrap', {
      description: 'Lock the npm dependencies of every Claude Code plugin',
      shell: TaskShell.bash(),
    });
    for (const plugin of plugins.filter((candidate) => candidate.packageJson)) {
      task.exec(
        `${UnifiedRelease.NPM_WAIT_LOOP} npm install --package-lock-only --ignore-scripts --no-audit --no-fund && { [ ! -f package-lock.json ] || mv -f package-lock.json npm-shrinkwrap.json; } && exit 0; echo "npm has not served the new version yet, retrying in ${UnifiedRelease.NPM_WAIT_INTERVAL_SECONDS}s"; sleep ${UnifiedRelease.NPM_WAIT_INTERVAL_SECONDS}; done; exit 1`,
        { name: `Shrinkwrap ${plugin.name}`, cwd: plugin.directory }
      );
    }
    return task;
  }

  private addWorkflow(
    root: NodeProject,
    credentials: GithubCredentials,
    nodeVersion: string,
    pnpmVersion: string
  ): GithubWorkflow {
    const workflow = new GithubWorkflow(
      root.github!,
      UnifiedRelease.WORKFLOW_NAME
    );
    workflow.on({
      workflowDispatch: {
        inputs: {
          dry_run: {
            description: 'Build without publishing, committing or tagging',
            required: false,
            type: 'boolean',
          },
        },
      },
    });
    const publishing =
      "${{ steps.check.outputs.skip != 'true' && !inputs.dry_run }}";
    const steps: JobStep[] = [
      ...credentials.setupSteps,
      WorkflowSteps.checkout({
        with: { fetchDepth: 0, token: credentials.tokenRef },
      }),
      WorkflowSteps.setupGitIdentity({
        gitIdentity: {
          name: 'github-actions[bot]',
          email: '41898282+github-actions[bot]@users.noreply.github.com',
        },
      }),
      {
        name: 'Setup pnpm',
        uses: 'pnpm/action-setup@v6.1.1',
        with: { version: pnpmVersion },
      },
      {
        name: 'Setup Node.js',
        uses: 'actions/setup-node@v7.2.0',
        with: {
          'node-version': nodeVersion,
          'registry-url': 'https://registry.npmjs.org',
        },
      },
      {
        name: 'Update npm for trusted publishing',
        run: 'npm install --global npm@latest',
      },
      { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
      { name: 'Bump version', run: 'pnpm exec projen bump' },
      {
        id: 'check',
        name: 'Check for a new version',
        run: [
          `if [ ! -s ${this.releaseTagFilePath} ]; then echo "No releasable commits"; echo "skip=true" >> $GITHUB_OUTPUT; exit 0; fi`,
          `TAG=$(cat ${this.releaseTagFilePath})`,
          'echo "tag=$TAG" >> $GITHUB_OUTPUT',
          'if git ls-remote --exit-code --tags origin "refs/tags/$TAG" > /dev/null; then echo "$TAG already exists"; echo "skip=true" >> $GITHUB_OUTPUT; else echo "skip=false" >> $GITHUB_OUTPUT; fi',
        ].join('\n'),
      },
      {
        name: 'Synchronize version',
        if: "${{ steps.check.outputs.skip != 'true' }}",
        run: `pnpm exec projen ${this.syncVersionTask.name}`,
      },
      {
        name: 'Build',
        if: "${{ steps.check.outputs.skip != 'true' }}",
        run: 'pnpm exec projen build',
      },
      {
        name: 'Publish npm packages',
        if: publishing,
        run: `pnpm exec projen ${this.publishTask.name}`,
      },
      {
        name: 'Lock plugin dependencies',
        if: publishing,
        run: `pnpm exec projen ${this.shrinkwrapTask.name}`,
      },
      {
        name: 'Commit, tag and push',
        if: publishing,
        env: { TAG: '${{ steps.check.outputs.tag }}' },
        run: [
          'git add --all',
          'git commit --message "chore(release): $TAG"',
          'git tag --annotate "$TAG" --message "$TAG"',
          `git push --atomic origin HEAD:${this.branch} "refs/tags/$TAG"`,
        ].join('\n'),
      },
      {
        id: 'publication',
        name: 'Record the publication',
        if: publishing,
        run: 'echo "published=true" >> $GITHUB_OUTPUT',
      },
      {
        name: 'Create GitHub release',
        if: publishing,
        env: {
          TAG: '${{ steps.check.outputs.tag }}',
          GH_TOKEN: credentials.tokenRef,
        },
        run: [
          'case "$TAG" in *-*) PRERELEASE=--prerelease ;; *) PRERELEASE= ;; esac',
          `gh release create "$TAG" --title "$TAG" --notes-file ${this.changelogFilePath} --verify-tag $PRERELEASE`,
        ].join('\n'),
      },
    ];
    workflow.addJob(UnifiedRelease.JOB_ID, {
      runsOn: ['ubuntu-latest'],
      outputs: {
        tag: { stepId: 'check', outputName: 'tag' },
        published: { stepId: 'publication', outputName: 'published' },
      },
      permissions: {
        contents: JobPermission.WRITE,
        idToken: JobPermission.WRITE,
      },
      env: { CI: 'true' },
      steps,
    });
    return workflow;
  }
}
