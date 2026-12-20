/**
 * The fields Claude Code sends on stdin to every hook.
 */
export interface HookInput {
  /**
   * Name of the event that fired, such as `PreToolUse`.
   */
  readonly hook_event_name?: string;

  /**
   * Working directory of the session when the event fired.
   */
  readonly cwd?: string;

  /**
   * Identifier of the session.
   */
  readonly session_id?: string;
}

/**
 * The input of a `PreToolUse` hook.
 */
export interface PreToolUseInput extends HookInput {
  /**
   * Name of the tool about to run, such as `Edit`.
   */
  readonly tool_name?: string;

  /**
   * Arguments of the tool call.
   */
  readonly tool_input?: {
    /**
     * File a file tool reads or writes.
     */
    readonly file_path?: string;

    /**
     * Notebook the `NotebookEdit` tool writes.
     */
    readonly notebook_path?: string;
  };
}

/**
 * The input of a `Stop` hook.
 */
export interface StopInput extends HookInput {
  /**
   * Whether Claude is already continuing because a `Stop` hook blocked it.
   */
  readonly stop_hook_active?: boolean;
}

/**
 * What a hook writes to stdout as JSON, or nothing when it has no decision to report.
 */
export type HookOutput = Record<string, unknown> | undefined;
