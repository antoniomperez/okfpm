declare const __OKFPM_VERSION__: string | undefined;

/**
 * The version of okfpm, injected when the package is bundled.
 */
export class OkfpmVersion {
  /**
   * Version reported when running from sources.
   */
  public static readonly DEVELOPMENT = '0.0.0-development';

  /**
   * The current version.
   */
  public static get current(): string {
    return typeof __OKFPM_VERSION__ === 'string'
      ? __OKFPM_VERSION__
      : OkfpmVersion.DEVELOPMENT;
  }
}
