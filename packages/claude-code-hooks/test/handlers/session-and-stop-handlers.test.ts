import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SessionStartHandler } from '../../src/handlers/session-start-handler.js';
import { StopHandler } from '../../src/handlers/stop-handler.js';
import { FakeOkfpmCli } from '../support/fake-okfpm-cli.js';
import { OkfDirectory } from '../support/okf-directory.js';

describe('SessionStartHandler', () => {
  let directory: OkfDirectory;

  beforeEach(async () => {
    directory = await OkfDirectory.create();
  });

  afterEach(async () => directory.dispose());

  it('does nothing outside an okfpm project', async () => {
    const cli = new FakeOkfpmCli();
    const handler = new SessionStartHandler(cli, {
      CLAUDE_PROJECT_DIR: directory.root,
    });
    expect(await handler.handle({})).toBeUndefined();
    expect(cli.calls).toEqual([]);
  });

  it('installs from the lock and tells Claude what is installed', async () => {
    const project = await directory.project();
    const cli = new FakeOkfpmCli().answer('install', {
      exitCode: 0,
      document: {
        schemaVersion: 1,
        installed: ['runbooks@1.2.0'],
        unchanged: ['security@2.0.0'],
        removed: [],
      },
    });
    const output = await new SessionStartHandler(cli, {
      CLAUDE_PROJECT_DIR: project,
    }).handle({ cwd: '/elsewhere' });
    expect(cli.calls).toEqual([`${project}: install --frozen-lockfile --json`]);
    expect(output).toEqual({
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext:
          'OKF bundles installed by okfpm from .okf/okfpm.lock: runbooks@1.2.0, security@2.0.0. Start from .okf/index.md. The files under .okf/<bundle>/ are read-only copies: never edit them.',
      },
    });
  });

  it('says nothing when the project has no bundles', async () => {
    const project = await directory.project();
    const cli = new FakeOkfpmCli().answer('install', {
      exitCode: 0,
      document: { schemaVersion: 1, installed: [], unchanged: [], removed: [] },
    });
    expect(
      await new SessionStartHandler(cli, {}).handle({ cwd: project })
    ).toBeUndefined();
  });

  it('reports a failed install without blocking', async () => {
    const project = await directory.project();
    const cli = new FakeOkfpmCli().answer('install', {
      exitCode: 1,
      error: '.okf/kb was modified locally',
    });
    const output = await new SessionStartHandler(cli, {}).handle({
      cwd: project,
    });
    expect(JSON.stringify(output)).toContain(
      'okfpm could not install the OKF bundles of this repository: .okf/kb was modified locally.'
    );
  });

  it('explains how to get the CLI when it is not available', async () => {
    const project = await directory.project();
    const output = await new SessionStartHandler(
      new FakeOkfpmCli(false),
      {}
    ).handle({
      cwd: project,
    });
    expect(JSON.stringify(output)).toContain('npm install --global okfpm');
  });
});

describe('StopHandler', () => {
  const modified = {
    exitCode: 1,
    error: '1 bundle(s) failed verification.',
    document: {
      schemaVersion: 1,
      valid: false,
      problems: [
        {
          name: 'kb',
          message:
            'was modified locally: its source of truth is ghcr.io/acme/kb',
          changes: { modified: ['guide.md'], added: [], removed: ['old.md'] },
        },
      ],
    },
  };
  let directory: OkfDirectory;

  beforeEach(async () => {
    directory = await OkfDirectory.create();
  });

  afterEach(async () => directory.dispose());

  it('lets Claude stop when every bundle is intact', async () => {
    const project = await directory.project();
    const cli = new FakeOkfpmCli().answer('verify', {
      exitCode: 0,
      document: { schemaVersion: 1, valid: true, problems: [] },
    });
    expect(
      await new StopHandler(cli, {}).handle({ cwd: project })
    ).toBeUndefined();
    expect(cli.calls).toEqual([`${project}: verify --json`]);
  });

  it('blocks once with the changed files and how to restore them', async () => {
    const project = await directory.project();
    const cli = new FakeOkfpmCli().answer('verify', modified);
    expect(await new StopHandler(cli, {}).handle({ cwd: project })).toEqual({
      decision: 'block',
      reason: [
        'The installed OKF bundles no longer match .okf/okfpm.lock:',
        '- .okf/kb was modified locally: its source of truth is ghcr.io/acme/kb',
        '  modified: guide.md',
        '  removed: old.md',
        'They are read-only copies whose source of truth is their registry. Restore them with `okfpm install --force`, which discards the local changes, and make any change to a bundle in the repository that publishes it.',
      ].join('\n'),
    });
  });

  it('only warns the user when Claude is already continuing because of the hook', async () => {
    const project = await directory.project();
    const cli = new FakeOkfpmCli().answer('verify', modified);
    const output = await new StopHandler(cli, {}).handle({
      cwd: project,
      stop_hook_active: true,
    });
    expect(output).not.toHaveProperty('decision');
    expect(output?.systemMessage).toMatch(/still do not match/);
  });

  it('warns without blocking when verify itself fails', async () => {
    const project = await directory.project();
    const cli = new FakeOkfpmCli().answer('verify', {
      exitCode: 1,
      error: '.okf/okfpm.yaml is not a valid okfpm manifest.',
    });
    expect(await new StopHandler(cli, {}).handle({ cwd: project })).toEqual({
      systemMessage:
        'okfpm could not verify the OKF bundles: .okf/okfpm.yaml is not a valid okfpm manifest.',
    });
  });

  it('does nothing outside an okfpm project or without the CLI', async () => {
    const cli = new FakeOkfpmCli();
    expect(
      await new StopHandler(cli, {}).handle({ cwd: directory.root })
    ).toBeUndefined();
    const project = await directory.project();
    expect(
      await new StopHandler(new FakeOkfpmCli(false), {}).handle({
        cwd: project,
      })
    ).toBeUndefined();
    expect(cli.calls).toEqual([]);
  });
});
