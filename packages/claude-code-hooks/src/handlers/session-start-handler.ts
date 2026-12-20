import { HookInput, HookOutput } from '../hook-event.js';
import { OkfProject } from '../okf-project.js';
import { OkfpmCli } from '../okfpm-cli.js';
import { HookHandler } from './hook-handler.js';

/**
 * `SessionStart`: installs exactly what `.okf/okfpm.lock` pins with
 * `okfpm install --frozen-lockfile`, since a fresh clone has no bundles because git ignores them,
 * and tells Claude what is installed or what went wrong. It never blocks the session and never
 * discards local changes.
 */
export class SessionStartHandler extends HookHandler {
  private static names(value: unknown): string[] {
    return Array.isArray(value)
      ? value.filter((name): name is string => typeof name === 'string')
      : [];
  }

  /**
   * {@inheritDoc HookHandler.name}
   */
  public readonly name = 'session-start';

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
  public async handle(input: HookInput): Promise<HookOutput> {
    const project = OkfProject.at(
      this.environment.CLAUDE_PROJECT_DIR ?? input.cwd
    );
    if (!project) {
      return undefined;
    }
    if (!this.cli.available) {
      return this.context(
        'This repository installs OKF bundles with okfpm, but the okfpm command line interface is not available, so the bundles in .okf/ may be missing. Tell the user to install Node.js 22.12 or later and okfpm (`npm install --global okfpm`), then run `okfpm install`.'
      );
    }
    const result = await this.cli.run(
      ['install', '--frozen-lockfile', '--json'],
      project.root
    );
    if (result.exitCode !== 0) {
      return this.context(
        `okfpm could not install the OKF bundles of this repository: ${result.error ?? 'unknown error'}. Tell the user before relying on .okf/, and never edit the files under .okf/<bundle>/.`
      );
    }
    const bundles = [
      ...SessionStartHandler.names(result.document?.installed),
      ...SessionStartHandler.names(result.document?.unchanged),
    ];
    if (bundles.length === 0) {
      return undefined;
    }
    return this.context(
      `OKF bundles installed by okfpm from .okf/okfpm.lock: ${bundles.join(', ')}. Start from .okf/index.md. The files under .okf/<bundle>/ are read-only copies: never edit them.`
    );
  }

  private context(text: string): HookOutput {
    return {
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: text,
      },
    };
  }
}
