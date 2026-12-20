import { expect, test } from 'claude-code/testing';

const BAND = {
  plugin: 'okfpm',
  surface: 'terminal',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 },
  },
} as const;

const VERIFY = JSON.stringify({ schemaVersion: 1, valid: true, problems: [] });
const OUTDATED = JSON.stringify({
  schemaVersion: 1,
  bundles: [
    {
      name: 'runbooks',
      requirement: 'localhost:5050/demo/runbooks:^1.0',
      current: '1.0.0',
      wanted: '1.1.0',
      latest: '1.1.0',
      updateAvailable: true,
    },
    {
      name: 'security',
      requirement: 'ghcr.io/acme/security:^2',
      current: '2.0.0',
      wanted: '2.0.0',
      latest: '2.0.0',
      updateAvailable: false,
    },
  ],
});

test('the band shows the bundles of an okfpm project and its updates', async ($, on) => {
  const ran: string[] = [];
  on('session.start', (_, e) => ({ cwd: e.cwd }));
  on('command.register', () => ({ value: { command: 'okfpm' } }));
  on('clock.every', () => ({ value: { id: 'timer' } }));
  on('clock.after', () => ({ value: { id: 'later' } }));
  on('session.root', () => ({ value: '/repo' }));
  on('fs.stat', () => ({ value: { size: 1 } }));
  on('process.run', (_, e) => {
    ran.push(e.argv.slice(2).join(' '));
    return {
      value: {
        exitCode: 0,
        stdout: e.argv.includes('outdated') ? OUTDATED : VERIFY,
        stderr: '',
      },
    };
  });

  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true });
  expect(ran).toEqual(['verify --json', 'outdated --json']);

  const ui = await $.ui.mount(BAND);
  expect((await ui.find({ type: 'Text', text: /bundles/ }))?.text).toBe(
    'okfpm · 2 bundles'
  );
  expect((await ui.find({ type: 'Text', text: /update/ }))?.text).toBe(
    '· update: runbooks 1.0.0 → 1.1.0 · /okfpm:update'
  );
  await ui.unmount();
});

test('the band says nothing outside an okfpm project', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }));
  on('command.register', () => ({ value: { command: 'okfpm' } }));
  on('clock.every', () => ({ value: { id: 'timer' } }));
  on('clock.after', () => ({ value: { id: 'later' } }));
  on('session.root', () => ({ value: '/elsewhere' }));
  on('fs.stat', () => {
    throw new Error('ENOENT');
  });

  await $.session.start({ cwd: '/elsewhere', surface: 'terminal', isInteractive: true });
  const ui = await $.ui.mount(BAND);
  expect(await ui.find({ type: 'Text', text: /okfpm/ })).toBeUndefined();
  await ui.unmount();
});

test('a refused edit of an installed bundle draws a quiet row instead of an error', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }));
  on('command.register', () => ({ value: { command: 'okfpm' } }));
  on('clock.every', () => ({ value: { id: 'timer' } }));
  on('clock.after', () => ({ value: { id: 'later' } }));
  on('session.root', () => ({ value: '/repo' }));
  on('fs.stat', () => ({ value: { size: 1 } }));
  on('process.run', (_, e) => ({
    value: {
      exitCode: 0,
      stdout: e.argv.includes('outdated') ? OUTDATED : VERIFY,
      stderr: '',
    },
  }));
  const refusal =
    'PreToolUse:Edit hook error: .okf/runbooks/ is an OKF bundle installed by okfpm: a read-only copy.';
  on('tool.call', () => ({
    ref: 1,
    result: `Error: ${refusal}`,
    text: refusal,
    isError: true,
  }));
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true });

  const call = await $.tool.call({
    tool: 'Edit',
    tool_use_id: 'toolu_1',
    file_path: '/repo/.okf/runbooks/guide.md',
    old_string: 'a',
    new_string: 'b',
  });
  expect(call.isError).toBe(true);

  const row = await $.ui.mount({
    plugin: 'okfpm',
    surface: 'terminal',
    component: 'ToolUse',
    requestId: 'toolu_1',
    props: {
      tool_use_id: 'toolu_1',
      tool: 'Edit',
      input: { file_path: '/repo/.okf/runbooks/guide.md' },
      isRunning: false,
      isErrored: true,
      isInterrupted: false,
      isExpanded: false,
    },
  });
  expect((await row.find({ type: 'Text' }))?.text).toBe(
    'okfpm kept /repo/.okf/runbooks/guide.md unchanged: it belongs to an installed OKF bundle, which is read-only.'
  );
  await row.unmount();
});

test('a modified bundle turns the band into a warning after the turn', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }));
  on('command.register', () => ({ value: { command: 'okfpm' } }));
  on('turn.complete', () => ({ text: '' }));
  on('clock.every', () => ({ value: { id: 'timer' } }));
  on('clock.after', () => ({ value: { id: 'later' } }));
  on('session.root', () => ({ value: '/repo' }));
  on('fs.stat', () => ({ value: { size: 1 } }));
  let modified = false;
  on('process.run', (_, e) => ({
    value: {
      exitCode: modified && e.argv.includes('verify') ? 1 : 0,
      stdout: e.argv.includes('outdated')
        ? OUTDATED
        : modified
          ? JSON.stringify({
              schemaVersion: 1,
              valid: false,
              problems: [{ name: 'runbooks', message: 'was modified locally' }],
            })
          : VERIFY,
      stderr: '',
    },
  }));

  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true });
  modified = true;
  await $.turn.complete({ answer: 'done', reason: 'answered' });

  const ui = await $.ui.mount(BAND);
  expect((await ui.find({ type: 'Text', text: /changed/ }))?.text).toBe(
    '· changed: runbooks · restore with okfpm install --force'
  );
  await ui.unmount();
});

const LIST = JSON.stringify({
  schemaVersion: 1,
  bundles: [
    {
      name: 'runbooks',
      requirement: 'localhost:5050/demo/runbooks:^1.0',
      state: 'modified',
      reference: 'localhost:5050/demo/runbooks:1.0.0@sha256:abc',
      tag: '1.0.0',
      digest: 'sha256:abc',
      title: 'Demo runbooks',
      description: 'How to run the demo API.',
    },
  ],
  authored: [
    { directory: 'wiki', title: 'Team wiki', description: 'How the team works.' },
  ],
});

test('/okfpm opens a side panel with the detail of every bundle', async ($, on) => {
  const opened: string[] = [];
  on('session.root', () => ({ value: '/repo' }));
  on('fs.stat', () => ({ value: { size: 1 } }));
  on('ui.open', (_, e) => {
    opened.push(e.id);
    return { value: { isPlaced: true } };
  });
  on('command.run', () => ({ text: '' }));
  let panes: { id: string }[] = [];
  on('ui.panes', () => ({ value: panes }));
  const commands: string[] = [];
  on('process.run', (_, e) => (commands.push(e.argv.slice(2).join(' ')), {
    value: {
      exitCode: 0,
      stdout: e.argv.includes('list')
        ? LIST
        : e.argv.includes('outdated')
          ? OUTDATED
          : JSON.stringify({
              schemaVersion: 1,
              valid: false,
              problems: [
                {
                  name: 'runbooks',
                  message: 'was modified locally',
                  changes: { modified: ['guide.md'], added: [], removed: [] },
                },
              ],
            }),
      stderr: '',
    },
  }));

  const ran = await $.command.run({ command: 'okfpm' });
  expect(ran.text).toBe('Opened the OKF bundles panel.');
  expect(opened).toEqual(['okfpm']);
  panes = [{ id: 'okfpm' }];
  expect((await $.command.run({ command: 'okfpm' })).text).toBe(
    'Refreshed the OKF bundles panel.'
  );
  expect(opened).toEqual(['okfpm']);

  const pane = await $.ui.mount({
    plugin: 'okfpm',
    surface: 'terminal',
    component: 'Pane',
    requestId: 'okfpm',
    props: {
      title: 'OKF bundles',
      isFocused: false,
      bodyColumns: 60,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 },
      view: {},
    },
  });
  for (const text of [
    'OKF bundles',
    '1 installed, 1 written here · 1 needs attention',
    'Written in this project',
    'Team wiki',
    ' source of truth ',
    'How the team works.',
    'wiki/',
    'Edit it directly; check it with okfpm validate --strict wiki',
    'Installed',
    'runbooks',
    '1.0.0',
    ' modified ',
    'Demo runbooks — How to run the demo API.',
    'localhost:5050/demo/runbooks',
    '^1.0',
    '1.1.0',
    'sha256:abc…',
    '  ~ guide.md',
    'Restore it with okfpm install --force',
  ]) {
    expect((await pane.find({ type: 'Text', text }))?.text).toBe(text);
  }

  commands.length = 0;
  await pane.press({ key: 'refresh' });
  expect(commands).toEqual(['list --json', 'verify --json', 'outdated --json']);
  await pane.unmount();
});
