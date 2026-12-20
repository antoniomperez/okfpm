import { posix } from 'node:path';
import { Bundle } from './bundle.js';
import { FrontmatterParser } from './frontmatter.js';
import { ValidationIssue, ValidationReport } from './validation-report.js';

/**
 * Checks a bundle against the structural rules of the OKF specification that are cheap to verify.
 */
export class BundleValidator {
  private static readonly LINK_PATTERN =
    /\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
  private static readonly RESERVED_FILES = new Set([
    Bundle.INDEX_FILE,
    Bundle.LOG_FILE,
  ]);

  /**
   * @param parser the frontmatter parser
   */
  public constructor(
    private readonly parser: FrontmatterParser = new FrontmatterParser()
  ) {}

  /**
   * Validates a bundle.
   *
   * @param bundle the bundle to validate
   */
  public validate(bundle: Bundle): ValidationReport {
    const issues: ValidationIssue[] = [];
    let conceptCount = 0;
    for (const path of bundle.markdownPaths) {
      const markdown = bundle.text(path) ?? '';
      const fileName = posix.basename(path);
      const frontmatter = this.parser.parse(markdown);
      if (frontmatter.kind === 'invalid') {
        issues.push({
          path,
          rule: 'frontmatter-syntax',
          message: `invalid frontmatter: ${frontmatter.reason}`,
        });
      }
      const type =
        frontmatter.kind === 'present' ? frontmatter.data.type : undefined;
      if (BundleValidator.RESERVED_FILES.has(fileName)) {
        if (type !== undefined) {
          issues.push({
            path,
            rule: 'reserved-file',
            message: `${fileName} is reserved and cannot be a concept`,
          });
        }
        if (
          fileName === Bundle.INDEX_FILE &&
          path !== Bundle.INDEX_FILE &&
          frontmatter.kind === 'present'
        ) {
          issues.push({
            path,
            rule: 'nested-index-frontmatter',
            message: 'only the bundle root index.md may have frontmatter',
          });
        }
        if (path === Bundle.INDEX_FILE && frontmatter.kind === 'present') {
          issues.push(...this.checkRootIndex(path, frontmatter.data));
        }
      } else if (type !== undefined) {
        if (typeof type !== 'string' || type.trim() === '') {
          issues.push({
            path,
            rule: 'concept-type',
            message: '"type" must be a non-empty string',
          });
        } else {
          conceptCount++;
        }
      }
      issues.push(...this.checkLinks(bundle, path, this.parser.body(markdown)));
    }
    if (conceptCount === 0) {
      issues.push({
        path: '.',
        rule: 'no-concepts',
        message: 'the bundle has no concepts (Markdown files with a "type")',
      });
    }
    return new ValidationReport(issues, conceptCount);
  }

  private checkRootIndex(
    path: string,
    data: Record<string, unknown>
  ): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    for (const key of [
      'okf_version',
      'title',
      'description',
      'license',
      'x-okfpm-repository',
    ]) {
      if (data[key] !== undefined && typeof data[key] !== 'string') {
        issues.push({
          path,
          rule: 'index-metadata',
          message: `"${key}" must be a quoted string`,
        });
      }
    }
    return issues;
  }

  private checkLinks(
    bundle: Bundle,
    path: string,
    body: string
  ): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    for (const match of body.matchAll(BundleValidator.LINK_PATTERN)) {
      const target = match[1];
      if (
        /^[a-z][a-z0-9+.-]*:/i.test(target) ||
        target.startsWith('#') ||
        target.startsWith('/')
      ) {
        continue;
      }
      const withoutFragment = this.decode(target.split('#')[0].split('?')[0]);
      if (withoutFragment === '') {
        continue;
      }
      const resolved = posix.normalize(
        posix.join(posix.dirname(path), withoutFragment)
      );
      if (resolved.startsWith('..')) {
        issues.push({
          path,
          rule: 'link-outside-bundle',
          message: `the link "${target}" points outside the bundle`,
        });
      } else if (
        !bundle.has(resolved) &&
        !bundle.paths.some((candidate) => candidate.startsWith(`${resolved}/`))
      ) {
        issues.push({
          path,
          rule: 'broken-link',
          message: `the link "${target}" points to a missing file`,
        });
      }
    }
    return issues;
  }

  private decode(target: string): string {
    try {
      return decodeURI(target);
    } catch {
      return target;
    }
  }
}
