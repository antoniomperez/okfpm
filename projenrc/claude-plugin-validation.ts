import { Component, Task } from 'projen';
import { GithubWorkflow, WorkflowSteps } from 'projen/lib/github';
import { JobPermission } from 'projen/lib/github/workflows-model';
import { NodeProject } from 'projen/lib/javascript';
import { ClaudeMarketplace } from './claude-marketplace';

/**
 * Options for the {@link ClaudePluginValidation} component.
 */
export interface ClaudePluginValidationOptions {
  /**
   * The marketplace whose manifest and plugins are validated.
   */
  readonly marketplace: ClaudeMarketplace;

  /**
   * Node.js version used to install Claude Code in the workflow.
   *
   * @default "22"
   */
  readonly nodeVersion?: string;
}

/**
 * Validates the marketplace and every plugin it lists with `claude plugin validate`, and runs
 * the tests of every plugin with a mod with `claude plugin test`. The plugins must already be
 * listed, and their mods declared, when the component is created.
 *
 * It adds a `plugin:validate` task, which needs Claude Code installed locally, and a `plugins`
 * workflow that installs Claude Code and runs the same checks on every pull request and push to
 * the default branch.
 */
export class ClaudePluginValidation extends Component {
  /**
   * npm package that installs the `claude` executable.
   */
  public static readonly CLAUDE_CODE_PACKAGE = '@anthropic-ai/claude-code';

  /**
   * The task that runs the validation.
   */
  public readonly task: Task;

  /**
   * The generated workflow.
   */
  public readonly workflow?: GithubWorkflow;

  /**
   * @param root the root project, which holds the marketplace
   * @param options the component options
   */
  public constructor(
    root: NodeProject,
    options: ClaudePluginValidationOptions
  ) {
    super(root);
    const directories = [
      '.',
      ...options.marketplace.listedPlugins.map((plugin) => plugin.directory),
    ];
    this.task = root.addTask('plugin:validate', {
      description:
        'Validate the Claude Code marketplace and its plugins (needs Claude Code installed)',
    });
    const tested = options.marketplace.listedPlugins
      .filter((plugin) => plugin.hasMod)
      .map((plugin) => plugin.directory);
    for (const directory of directories) {
      this.task.exec(`claude plugin validate ${directory}`);
    }
    for (const directory of tested) {
      this.task.exec(`claude plugin test ${directory}`);
    }

    if (!root.github) {
      return;
    }
    this.workflow = new GithubWorkflow(root.github, 'plugins');
    this.workflow.on({
      pullRequest: {},
      push: { branches: ['main'] },
      workflowDispatch: {},
    });
    this.workflow.addJob('validate', {
      runsOn: ['ubuntu-latest'],
      permissions: { contents: JobPermission.READ },
      steps: [
        WorkflowSteps.checkout(),
        {
          name: 'Setup Node.js',
          uses: 'actions/setup-node@v7.2.0',
          with: { 'node-version': options.nodeVersion ?? '22' },
        },
        {
          name: 'Install Claude Code',
          run: `npm install --global ${ClaudePluginValidation.CLAUDE_CODE_PACKAGE}`,
        },
        ...directories.map((directory) => ({
          name: `Validate ${directory === '.' ? 'the marketplace' : directory}`,
          run: `claude plugin validate ${directory}`,
        })),
        ...tested.map((directory) => ({
          name: `Test the mod of ${directory}`,
          run: `claude plugin test ${directory}`,
        })),
      ],
    });
  }
}
