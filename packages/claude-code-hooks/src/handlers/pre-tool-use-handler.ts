import { HookOutput, PreToolUseInput } from '../hook-event.js';
import { OkfProject } from '../okf-project.js';
import { HookHandler } from './hook-handler.js';

/**
 * `PreToolUse`: denies file edits inside an installed bundle, `.okf/<bundle>/`, because the
 * bundle is a read-only copy whose source of truth is its registry.
 */
export class PreToolUseHandler extends HookHandler<PreToolUseInput> {
  /**
   * Tools that write files, which the hook applies to.
   */
  public static readonly FILE_TOOLS: readonly string[] = [
    'Edit',
    'Write',
    'MultiEdit',
    'NotebookEdit',
  ];

  /**
   * {@inheritDoc HookHandler.name}
   */
  public readonly name = 'pre-tool-use';

  /**
   * {@inheritDoc HookHandler.handle}
   */
  public handle(input: PreToolUseInput): Promise<HookOutput> {
    const file = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
    if (
      !file ||
      !PreToolUseHandler.FILE_TOOLS.includes(input.tool_name ?? '')
    ) {
      return Promise.resolve(undefined);
    }
    const managed = OkfProject.managedBundleOf(
      file,
      input.cwd ?? process.cwd()
    );
    if (!managed) {
      return Promise.resolve(undefined);
    }
    const bundle = `${OkfProject.DIRECTORY}/${managed.bundle}/`;
    return Promise.resolve({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: [
          `${bundle} is an OKF bundle installed by okfpm: a read-only copy whose source of truth is the registry recorded in ${OkfProject.DIRECTORY}/okfpm.lock.`,
          'Do not edit it. Make the change in the repository that publishes the bundle, or run `okfpm update` to install a newer version.',
        ].join(' '),
      },
    });
  }
}
