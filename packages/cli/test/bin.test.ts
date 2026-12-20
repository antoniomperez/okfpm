import { describe, expect, it } from 'vitest';
import { BundledCli } from './support/bundled-cli.js';

describe.skipIf(!BundledCli.isBuilt)('bundled executable', () => {
  it('starts and reports its version', async () => {
    const { stdout } = await BundledCli.exec('--version');
    expect(stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('lists its commands', async () => {
    const { stdout } = await BundledCli.exec('--help');
    for (const command of ['validate', 'pack', 'push', 'pull', 'inspect']) {
      expect(stdout).toContain(command);
    }
  });
});
