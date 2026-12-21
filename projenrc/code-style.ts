import { javascript } from 'projen';

/**
 * Formatting and toolchain settings shared by every project of the repository.
 */
export class CodeStyle {
  /**
   * TypeScript version used by every project.
   */
  public static readonly TYPESCRIPT_VERSION = '~5.9.0';

  /**
   * pnpm version used by every project.
   */
  public static readonly PNPM_VERSION = '11.9.0';

  /**
   * Minimum Node.js version supported by the published packages.
   */
  public static readonly MIN_NODE_VERSION = '22.12.0';

  /**
   * Node.js version used by the GitHub workflows, which must satisfy pnpm.
   */
  public static readonly WORKFLOW_NODE_VERSION = '22';

  /**
   * Lowest Node.js version the documentation site builds with, which Astro sets.
   */
  public static readonly DOCS_MIN_NODE_VERSION = '22.23.4';

  /**
   * Prettier options shared by every project.
   */
  public static get prettierOptions(): javascript.PrettierOptions {
    return {
      settings: {
        trailingComma: javascript.TrailingComma.ES5,
        singleQuote: true,
        bracketSpacing: true,
        semi: true,
      },
    };
  }
}
