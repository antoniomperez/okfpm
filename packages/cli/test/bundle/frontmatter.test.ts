import { describe, expect, it } from 'vitest';
import { FrontmatterParser } from '../../src/bundle/frontmatter.js';

describe('FrontmatterParser', () => {
  const parser = new FrontmatterParser();

  it('reads a YAML mapping', () => {
    expect(parser.parse('---\ntype: concept\ntitle: A\n---\nbody')).toEqual({
      kind: 'present',
      data: { type: 'concept', title: 'A' },
    });
  });

  it('reports a document without frontmatter as absent', () => {
    expect(parser.parse('# Title\n---\n')).toEqual({ kind: 'absent' });
  });

  it('rejects duplicate keys', () => {
    expect(parser.parse('---\ntype: a\ntype: b\n---\n').kind).toBe('invalid');
  });

  it('rejects a block that is not closed', () => {
    expect(parser.parse('---\ntype: a\n')).toMatchObject({ kind: 'invalid' });
  });

  it('rejects a block that is not a mapping', () => {
    expect(parser.parse('---\n- a\n- b\n---\n')).toMatchObject({
      kind: 'invalid',
    });
  });

  it('accepts Windows line endings and an empty block', () => {
    expect(parser.parse('---\r\n---\r\nbody')).toEqual({
      kind: 'present',
      data: {},
    });
  });

  it('returns the body without the frontmatter', () => {
    expect(parser.body('---\ntype: a\n---\n# Body')).toBe('# Body');
    expect(parser.body('# Only body')).toBe('# Only body');
  });
});
