/**
 * A bundle that `okfpm update` would change, from `okfpm outdated --json`.
 */
export type OkfpmUpdate = {
  name: string;
  current: string | null;
  wanted: string;
};

/**
 * A bundle that `okfpm verify --json` reports as missing, not locked or modified.
 */
export type OkfpmProblem = {
  name: string;
  message: string;
};

/**
 * What the okfpm mod knows about the OKF bundles of the session's project.
 */
export type OkfpmStatus = {
  /**
   * Bundles declared in `.okf/okfpm.yaml`, or null when `okfpm outdated` could not run.
   */
  bundles: number | null;
  updates: readonly OkfpmUpdate[];
  problems: readonly OkfpmProblem[];
};

/**
 * One bundle as the side panel shows it, merged from `okfpm list`, `okfpm outdated` and
 * `okfpm verify`.
 */
export type OkfpmBundleDetail = {
  name: string;
  requirement: string;
  state: 'intact' | 'modified' | 'missing' | 'not-locked';
  tag: string | null;
  digest: string | null;
  title: string | null;
  description: string | null;
  wanted: string | null;
  latest: string | null;
  updateAvailable: boolean;
  changes: readonly string[];
};

/**
 * A bundle the project writes itself, from the `authored` list of `okfpm list --json`.
 */
export type OkfpmAuthoredBundle = {
  directory: string;
  title: string | null;
  description: string | null;
};

declare module 'claude-code' {
  interface PluginState {
    okfpm: {
      /**
       * The status of the project, or null outside an okfpm project.
       */
      status: OkfpmStatus | null;
      /**
       * Tool calls the okfpm `PreToolUse` hook refused because they wrote to an installed bundle.
       */
      protectedCalls: readonly string[];
      /**
       * The bundles the side panel lists, or null until `/okfpm` first opens it.
       */
      details: readonly OkfpmBundleDetail[] | null;
      /**
       * The bundles the project writes itself, as the side panel lists them.
       */
      authored: readonly OkfpmAuthoredBundle[];
    };
  }
}
