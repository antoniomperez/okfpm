import { HookOutput, StopInput } from '../hook-event.js';
import { OkfProject } from '../okf-project.js';
import { OkfpmCli } from '../okfpm-cli.js';
import { HookHandler } from './hook-handler.js';

/**
 * A problem reported by `okfpm verify --json`.
 */
interface VerificationProblem {
  /**
   * The bundle with the problem.
   */
  readonly name: string;

  /**
   * What is wrong.
   */
  readonly message: string;

  /**
   * The files that differ, by kind of change.
   */
  readonly changes?: Record<string, string[]>;
}

/**
 * `Stop`: runs `okfpm verify` and, when an installed bundle is missing or was modified, for
 * example through the Bash tool that `PreToolUse` does not cover, keeps Claude working and asks it
 * to restore the bundles with `okfpm install --force`.
 *
 * When Claude is already continuing because of this hook, it does not block again: it only warns
 * the user, so a problem Claude cannot fix never traps the session.
 */
export class StopHandler extends HookHandler<StopInput> {
  private static problems(value: unknown): VerificationProblem[] {
    return Array.isArray(value)
      ? value.filter(
          (problem): problem is VerificationProblem =>
            typeof problem === 'object' &&
            problem !== null &&
            typeof (problem as VerificationProblem).name === 'string' &&
            typeof (problem as VerificationProblem).message === 'string'
        )
      : [];
  }

  /**
   * {@inheritDoc HookHandler.name}
   */
  public readonly name = 'stop';

  /**
   * @param cli runs the okfpm command line interface
   * @param environment the environment, whose `CLAUDE_PROJECT_DIR` is the session directory
   */
  public constructor(
    private readonly cli: OkfpmCli,
    private readonly environment: NodeJS.ProcessEnv = process.env
  ) {
    super();
  }

  /**
   * {@inheritDoc HookHandler.handle}
   */
  public async handle(input: StopInput): Promise<HookOutput> {
    const project = OkfProject.at(
      this.environment.CLAUDE_PROJECT_DIR ?? input.cwd
    );
    if (!project || !this.cli.available) {
      return undefined;
    }
    const result = await this.cli.run(['verify', '--json'], project.root);
    const problems = StopHandler.problems(result.document?.problems);
    if (result.exitCode === 0 || problems.length === 0) {
      return result.exitCode === 0
        ? undefined
        : {
            systemMessage: `okfpm could not verify the OKF bundles: ${result.error ?? 'unknown error'}`,
          };
    }
    const details = problems.flatMap((problem) => [
      `- ${OkfProject.DIRECTORY}/${problem.name} ${problem.message}`,
      ...Object.entries(problem.changes ?? {}).flatMap(([kind, paths]) =>
        paths.map((path) => `  ${kind}: ${path}`)
      ),
    ]);
    if (input.stop_hook_active) {
      return {
        systemMessage: [
          'The installed OKF bundles still do not match .okf/okfpm.lock:',
          ...details,
          'Run `okfpm install --force` to restore them.',
        ].join('\n'),
      };
    }
    return {
      decision: 'block',
      reason: [
        'The installed OKF bundles no longer match .okf/okfpm.lock:',
        ...details,
        'They are read-only copies whose source of truth is their registry. Restore them with `okfpm install --force`, which discards the local changes, and make any change to a bundle in the repository that publishes it.',
      ].join('\n'),
    };
  }
}
