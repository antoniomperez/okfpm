import { describe, expect, it } from 'vitest';
import { CliReference } from '../tools/cli-reference.js';
import { HelpSource } from '../tools/help-source.js';

class FakeHelpSource implements HelpSource {
  public async help(command?: string): Promise<string> {
    switch (command) {
      case undefined:
        return [
          'Usage: okfpm [options] [command]',
          '',
          'Package manager for OKF bundles',
          '',
          'Commands:',
          '  init [options]     Prepare a project',
          '  list|ls [options]  List the bundles of the project and the versions',
          '                     installed',
          '  help [command]     display help for command',
          '',
        ].join('\n');
      case 'init':
        return 'Usage: okfpm init [options]\n\nPrepare a project\n\nOptions:\n  --author <directory...>  bundles written here\n';
      default:
        return `Usage: okfpm ${command}|ls [options]\n\nList the bundles\n\nOptions:\n  --json  print JSON\n`;
    }
  }
}

describe('CliReference', () => {
  it('renders one section per command from its --help, aliases included', async () => {
    const page = await new CliReference(new FakeHelpSource(), 'okfpm').render();
    expect(page.startsWith('---\ntitle: CLI commands\n')).toBe(true);
    expect(page).toContain(CliReference.GENERATED_NOTICE);
    expect(page).toContain(
      '## `okfpm init`\n\nPrepare a project.\n\n```text\nUsage: okfpm init [options]\n\nOptions:\n  --author <directory...>  bundles written here\n```'
    );
    expect(page).toContain(
      '## `okfpm list`\n\nList the bundles.\n\nAlso available as `okfpm ls`.'
    );
    expect(page).not.toContain('## `okfpm help`');
    expect(page.endsWith('```\n')).toBe(true);
  });
});
