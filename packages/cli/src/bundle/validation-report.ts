/**
 * A problem found while validating a bundle.
 */
export interface ValidationIssue {
  /**
   * Relative path of the file with the problem.
   */
  readonly path: string;

  /**
   * Stable identifier of the rule that found the problem.
   */
  readonly rule: string;

  /**
   * Description of the problem.
   */
  readonly message: string;
}

/**
 * The problems found while validating a bundle.
 */
export class ValidationReport {
  /**
   * @param issues the problems found
   * @param conceptCount the number of concepts in the bundle
   */
  public constructor(
    public readonly issues: readonly ValidationIssue[],
    public readonly conceptCount: number
  ) {}

  /**
   * Whether no problem was found.
   */
  public get isValid(): boolean {
    return this.issues.length === 0;
  }

  /**
   * Formats every issue as one line.
   */
  public format(): string[] {
    return this.issues.map(
      (issue) => `${issue.path}: ${issue.message} [${issue.rule}]`
    );
  }
}
