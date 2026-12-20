import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PreToolUseHandler } from '../../src/handlers/pre-tool-use-handler.js';
import { OkfDirectory } from '../support/okf-directory.js';

describe('PreToolUseHandler', () => {
  const handler = new PreToolUseHandler();
  let directory: OkfDirectory;

  beforeEach(async () => {
    directory = await OkfDirectory.create();
  });

  afterEach(async () => directory.dispose());

  it('denies file tools inside an installed bundle', async () => {
    const project = await directory.project();
    for (const tool of PreToolUseHandler.FILE_TOOLS) {
      const output = await handler.handle({
        tool_name: tool,
        cwd: project,
        tool_input: {
          file_path: join(project, '.okf', 'runbooks', 'guide.md'),
        },
      });
      expect(output).toMatchObject({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
        },
      });
      expect(
        (output!.hookSpecificOutput as { permissionDecisionReason: string })
          .permissionDecisionReason
      ).toMatch(/^\.okf\/runbooks\/ is an OKF bundle installed by okfpm/);
    }
  });

  it('resolves relative paths, notebooks and nested projects', async () => {
    const project = await directory.project('apps/docs');
    expect(
      await handler.handle({
        tool_name: 'Edit',
        cwd: directory.root,
        tool_input: { file_path: 'apps/docs/.okf/kb/deep/concept.md' },
      })
    ).toBeDefined();
    expect(
      await handler.handle({
        tool_name: 'NotebookEdit',
        cwd: project,
        tool_input: { notebook_path: '.okf/kb/analysis.ipynb' },
      })
    ).toBeDefined();
  });

  it('allows the files okfpm keeps for editing and everything outside .okf/', async () => {
    const project = await directory.project();
    for (const file of [
      '.okf/okfpm.yaml',
      'README.md',
      'docs/.okf-notes/a.md',
    ]) {
      expect(
        await handler.handle({
          tool_name: 'Write',
          cwd: project,
          tool_input: { file_path: join(project, file) },
        })
      ).toBeUndefined();
    }
  });

  it('ignores .okf directories okfpm does not manage and tools that do not write files', async () => {
    await directory.write('other/.okf/kb/a.md', 'not managed');
    expect(
      await handler.handle({
        tool_name: 'Edit',
        cwd: directory.root,
        tool_input: { file_path: join(directory.root, 'other/.okf/kb/a.md') },
      })
    ).toBeUndefined();
    const project = await directory.project();
    expect(
      await handler.handle({
        tool_name: 'Read',
        cwd: project,
        tool_input: { file_path: join(project, '.okf/kb/a.md') },
      })
    ).toBeUndefined();
  });
});
