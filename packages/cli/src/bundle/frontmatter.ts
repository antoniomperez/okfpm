import { isMap, parseDocument } from 'yaml';

/**
 * The outcome of reading the YAML frontmatter of a Markdown document.
 */
export type FrontmatterResult =
  | { readonly kind: 'absent' }
  | { readonly kind: 'invalid'; readonly reason: string }
  | { readonly kind: 'present'; readonly data: Record<string, unknown> };

/**
 * Reads the YAML frontmatter of OKF Markdown documents.
 *
 * Following the OKF specification, the document must start with a line that is exactly `---`
 * and the block ends at the next such line. The block must be a YAML 1.2 mapping, parsed with
 * the core schema, without duplicate keys.
 */
export class FrontmatterParser {
  private static readonly DELIMITER = '---';

  /**
   * Reads the frontmatter of a document.
   *
   * @param markdown the full Markdown document
   */
  public parse(markdown: string): FrontmatterResult {
    const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
    if (lines[0] !== FrontmatterParser.DELIMITER) {
      return { kind: 'absent' };
    }
    const end = lines.indexOf(FrontmatterParser.DELIMITER, 1);
    if (end === -1) {
      return {
        kind: 'invalid',
        reason: 'the frontmatter block is not closed with "---"',
      };
    }
    const document = parseDocument(lines.slice(1, end).join('\n'), {
      schema: 'core',
      uniqueKeys: true,
      prettyErrors: false,
    });
    if (document.errors.length > 0) {
      return { kind: 'invalid', reason: document.errors[0].message };
    }
    if (document.contents === null) {
      return { kind: 'present', data: {} };
    }
    if (!isMap(document.contents)) {
      return {
        kind: 'invalid',
        reason: 'the frontmatter is not a YAML mapping',
      };
    }
    return {
      kind: 'present',
      data: document.toJS() as Record<string, unknown>,
    };
  }

  /**
   * Returns the document without its frontmatter block.
   *
   * @param markdown the full Markdown document
   */
  public body(markdown: string): string {
    const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
    if (lines[0] !== FrontmatterParser.DELIMITER) {
      return markdown;
    }
    const end = lines.indexOf(FrontmatterParser.DELIMITER, 1);
    return end === -1 ? markdown : lines.slice(end + 1).join('\n');
  }
}
