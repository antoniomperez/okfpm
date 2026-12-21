import { TrustTierName } from './trust-tier.js';

/**
 * The trust tier of one concept of a bundle.
 */
export interface ConceptTrust {
  /**
   * Relative path of the concept.
   */
  readonly path: string;

  /**
   * The trust tier of the concept, from its current verification events.
   */
  readonly tier: TrustTierName;
}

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
   * Rules that fail validation even without strict mode, because the user asked for them.
   */
  public static readonly REQUIRED_RULES: ReadonlySet<string> = new Set([
    'unreviewed-concept',
  ]);

  /**
   * @param issues the problems found
   * @param conceptCount the number of concepts in the bundle
   * @param trust the trust tier of every concept, sorted by path
   */
  public constructor(
    public readonly issues: readonly ValidationIssue[],
    public readonly conceptCount: number,
    public readonly trust: readonly ConceptTrust[] = []
  ) {}

  /**
   * The concepts that are not human-reviewed, sorted by path.
   */
  public get unreviewed(): ConceptTrust[] {
    return this.trust.filter((concept) => concept.tier !== 'human-reviewed');
  }

  /**
   * Whether no problem was found.
   */
  public get isValid(): boolean {
    return this.issues.length === 0;
  }

  /**
   * The issues that fail validation: every issue in strict mode, else only those of
   * {@link ValidationReport.REQUIRED_RULES}.
   *
   * @param strict whether every issue fails validation
   */
  public failures(strict: boolean): ValidationIssue[] {
    return this.issues.filter(
      (issue) => strict || ValidationReport.REQUIRED_RULES.has(issue.rule)
    );
  }

  /**
   * Formats issues as one line each.
   *
   * @param issues the issues to format, every issue of the report by default
   */
  public format(issues: readonly ValidationIssue[] = this.issues): string[] {
    return issues.map(
      (issue) => `${issue.path}: ${issue.message} [${issue.rule}]`
    );
  }
}
