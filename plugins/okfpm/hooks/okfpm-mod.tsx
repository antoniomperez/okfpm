import { atom, read, update } from 'claude-code';
import type { Register } from 'claude-code';

import { OkfpmReport } from './okfpm-report';

const status = atom({ plugin: 'okfpm', key: 'status' } as const, null);
const protectedCalls = atom(
  { plugin: 'okfpm', key: 'protectedCalls' } as const,
  []
);


const details = atom({ plugin: 'okfpm', key: 'details' } as const, null);
const authored = atom({ plugin: 'okfpm', key: 'authored' } as const, []);

const PANE = 'okfpm';
const PANE_TITLE = 'OKF bundles';
const FILE_TOOLS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];
const PROTECTED_REASON = 'is an OKF bundle installed by okfpm';
const CHANGING_COMMAND = /\bokfpm\s+(install|update|add|remove)\b/;
const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

export const register: Register = (on) => {
  let updatesDue = true;

  on('session.start', async ($, e, next) => {
    const started = await next(e);
    await $.command.register({
      name: 'okfpm',
      description: 'Show the OKF bundles of this project in a side panel',
    });
    $.clock.every(UPDATE_CHECK_INTERVAL_MS, () => {
      updatesDue = true;
    });
    const cwd = await $.session.root();
    const isProject = await $.fs
      .stat(`${cwd}/${OkfpmReport.MANIFEST}`)
      .then(() => true, () => false);
    if (isProject) {
      const bundled = `${$.plugin.root}/${OkfpmReport.BUNDLED_CLI}`;
      const command = OkfpmReport.command(
        await $.fs.stat(bundled).then(() => bundled, () => null)
      );
      const verify = await $.process
        .run([...command, 'verify', '--json'], { cwd })
        .then((ran) => ran.stdout, () => '');
      const outdated = await $.process
        .run([...command, 'outdated', '--json'], { cwd, timeoutMs: 60_000 })
        .then((ran) => ran.stdout, () => '');
      updatesDue = false;
      await update($, status, (previous) =>
        OkfpmReport.status(verify, outdated, previous)
      );
    }
    return started;
  });

  on('command.run', { command: 'okfpm' }, async ($) => {
    const root = await $.session.root();
    const isProject = await $.fs
      .stat(`${root}/${OkfpmReport.MANIFEST}`)
      .then(() => true, () => false);
    if (!isProject) {
      return {
        text: 'This project has no .okf/okfpm.yaml: run `okfpm init` to start using OKF bundles.',
      };
    }
    const bundled = `${$.plugin.root}/${OkfpmReport.BUNDLED_CLI}`;
    const command = OkfpmReport.command(
      await $.fs.stat(bundled).then(() => bundled, () => null)
    );
    const list = await $.process
      .run([...command, 'list', '--json'], { cwd: root })
      .then((ran) => ran.stdout, () => '');
    const verify = await $.process
      .run([...command, 'verify', '--json'], { cwd: root })
      .then((ran) => ran.stdout, () => '');
    const outdated = await $.process
      .run([...command, 'outdated', '--json'], { cwd: root, timeoutMs: 60_000 })
      .then((ran) => ran.stdout, () => '');
    await update($, details, (previous) =>
      OkfpmReport.details(list, outdated, verify, previous)
    );
    await update($, authored, () => OkfpmReport.authored(list));
    await update($, status, (previous) =>
      OkfpmReport.status(verify, outdated, previous)
    );
    const isOpen = (await $.ui.panes()).some((pane) => pane.id === PANE);
    if (isOpen) {
      return { text: 'Refreshed the OKF bundles panel.' };
    }
    await $.ui.open({ id: PANE, title: PANE_TITLE });
    return { text: 'Opened the OKF bundles panel.' };
  }).catch(($, e, next) => ({
    text: `okfpm could not refresh the OKF bundles panel (${next.error.kind}${next.error.message ? `: ${next.error.message}` : ''}). Run \`okfpm list\` to see the bundles.`,
  }));

  on('tool.call', async ($, e, next) => {
    const result = await next(e);
    const refusal =
      typeof result.deny === 'string'
        ? result.deny
        : result.isError === true && typeof result.text === 'string'
          ? result.text
          : '';
    if (FILE_TOOLS.includes(e.tool) && refusal.includes(PROTECTED_REASON)) {
      await update($, protectedCalls, (calls) => [
        ...calls.slice(-49),
        e.tool_use_id,
      ]);
    }
    const command = (e as { command?: unknown }).command;
    if (
      e.tool === 'Bash' &&
      typeof command === 'string' &&
      CHANGING_COMMAND.test(command)
    ) {
      updatesDue = true;
    }
    return result;
  }).catch(($, e, next) => next(e));

  on('turn.complete', async ($, e, next) => {
    const completed = await next(e);
    const cwd = await $.session.root();
    const isProject = await $.fs
      .stat(`${cwd}/${OkfpmReport.MANIFEST}`)
      .then(() => true, () => false);
    if (!isProject) {
      await update($, status, () => null);
    } else {
      const bundled = `${$.plugin.root}/${OkfpmReport.BUNDLED_CLI}`;
      const command = OkfpmReport.command(
        await $.fs.stat(bundled).then(() => bundled, () => null)
      );
      const verify = await $.process
        .run([...command, 'verify', '--json'], { cwd })
        .then((ran) => ran.stdout, () => '');
      const checkUpdates = updatesDue;
      updatesDue = false;
      const outdated = checkUpdates
        ? await $.process
            .run([...command, 'outdated', '--json'], { cwd, timeoutMs: 60_000 })
            .then((ran) => ran.stdout, () => '')
        : null;
      await update($, status, (previous) =>
        OkfpmReport.status(verify, outdated, previous)
      );
      if ((await read($, details)) !== null) {
        const list = await $.process
          .run([...command, 'list', '--json'], { cwd })
          .then((ran) => ran.stdout, () => '');
        await update($, details, (previous) =>
          OkfpmReport.details(list, outdated, verify, previous)
        );
        await update($, authored, () => OkfpmReport.authored(list));
      }
    }
    return completed;
  });

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const current = await read($, status);
    if (e.props.hasSurvey || current === null) {
      return next(e);
    }
    const { Box, Text } = $.ui.resolve(e);
    const band = OkfpmReport.band(current);
    return (
      <Box gap="sm">
        <Text dimColor>{band.summary}</Text>
        {band.tone === 'quiet' ? (
          <Text dimColor>· {band.detail}</Text>
        ) : (
          <Text color={band.tone === 'warning' ? 'warning' : 'suggestion'}>
            · {band.detail}
          </Text>
        )}
      </Box>
    );
  });

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const calls = await read($, protectedCalls);
    const isProtected =
      calls.includes(e.props.tool_use_id) ||
      (FILE_TOOLS.includes(e.props.tool) &&
        e.props.isErrored &&
        String(e.props.output ?? '').includes(PROTECTED_REASON));
    if (e.props.isExpanded === true || !isProtected) {
      return next(e);
    }
    const { Box, Text } = $.ui.resolve(e);
    const input = (e.props.input ?? {}) as {
      file_path?: string;
      notebook_path?: string;
    };
    return (
      <Box>
        <Text dimColor>
          okfpm kept {input.file_path ?? input.notebook_path ?? 'the file'}{' '}
          unchanged: it belongs to an installed OKF bundle, which is read-only.
        </Text>
      </Box>
    );
  });

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e);
    const bundles = (await read($, details)) ?? [];
    const written = await read($, authored);
    const summary = OkfpmReport.panelSummary(bundles, written);
    const color = (tone: 'warning' | 'update' | 'ok'): string =>
      tone === 'warning' ? 'warning' : tone === 'update' ? 'suggestion' : 'success';
    return (
      <Box flexDirection="column" gap={1} paddingX={1}>
        <Box justifyContent="space-between" alignItems="center">
          <Box gap={1}>
            <Text bold>OKF bundles</Text>
            <Text color={color(summary.tone)}>{summary.text}</Text>
          </Box>
          <Button
            key="refresh"
            label="Refresh"
            onPress={async () => {
              const root = await $.session.root();
              const bundled = `${$.plugin.root}/${OkfpmReport.BUNDLED_CLI}`;
              const command = OkfpmReport.command(
                await $.fs.stat(bundled).then(() => bundled, () => null)
              );
              const list = await $.process
                .run([...command, 'list', '--json'], { cwd: root })
                .then((ran) => ran.stdout, () => '');
              const verify = await $.process
                .run([...command, 'verify', '--json'], { cwd: root })
                .then((ran) => ran.stdout, () => '');
              const outdated = await $.process
                .run([...command, 'outdated', '--json'], { cwd: root, timeoutMs: 60_000 })
                .then((ran) => ran.stdout, () => '');
              await update($, details, (previous) =>
                OkfpmReport.details(list, outdated, verify, previous)
              );
              await update($, authored, () => OkfpmReport.authored(list));
              await update($, status, (previous) =>
                OkfpmReport.status(verify, outdated, previous)
              );
            }}
          />
        </Box>
        <Box flexDirection="column" gap={1} overflowY="scroll">
          {written.length > 0 && <Text bold>Written in this project</Text>}
          {written.map((bundle) => (
            <Box
              key={`authored-${bundle.directory}`}
              flexDirection="column"
              borderStyle="round"
              borderColor="suggestion"
              paddingX={1}
            >
              <Box justifyContent="space-between">
                <Text bold>{bundle.title ?? bundle.directory}</Text>
                <Text color="suggestion" inverse>
                  {' source of truth '}
                </Text>
              </Box>
              {bundle.description !== null && <Text>{bundle.description}</Text>}
              <Box gap={1} marginTop={1}>
                <Box width={8}>
                  <Text dimColor>path</Text>
                </Box>
                <Text>{`${bundle.directory}/`}</Text>
              </Box>
              <Box marginTop={1}>
                <Text dimColor>
                  {`Edit it directly; check it with okfpm validate --strict ${bundle.directory}`}
                </Text>
              </Box>
            </Box>
          ))}
          {written.length > 0 && bundles.length > 0 && <Text bold>Installed</Text>}
          {bundles.length === 0 ? (
            <Text dimColor>
              No installed bundles yet. Add one with /okfpm:add.
            </Text>
          ) : (
            bundles.map((bundle) => {
              const card = OkfpmReport.panelCard(bundle);
              return (
                <Box
                  key={bundle.name}
                  flexDirection="column"
                  borderStyle="round"
                  borderColor={color(card.tone)}
                  paddingX={1}
                >
                  <Box justifyContent="space-between">
                    <Box gap={1}>
                      <Text bold>{bundle.name}</Text>
                      <Text dimColor>{bundle.tag ?? '-'}</Text>
                    </Box>
                    <Text color={color(card.tone)} inverse>
                      {` ${card.status} `}
                    </Text>
                  </Box>
                  {card.heading !== null && <Text>{card.heading}</Text>}
                  <Box flexDirection="column" marginTop={1}>
                    {card.fields.map((field) => (
                      <Box gap={1}>
                        <Box width={8}>
                          <Text dimColor>{field.label}</Text>
                        </Box>
                        <Text wrap="truncate-end">{field.value}</Text>
                      </Box>
                    ))}
                  </Box>
                  {card.changes.length > 0 && (
                    <Box flexDirection="column" marginTop={1}>
                      <Text color="warning">Local changes</Text>
                      {card.changes.map((change) => (
                        <Text color="warning">{`  ${change}`}</Text>
                      ))}
                    </Box>
                  )}
                  {card.action !== null && (
                    <Box marginTop={1}>
                      <Text color={color(card.tone)}>{card.action}</Text>
                    </Box>
                  )}
                </Box>
              );
            })
          )}
        </Box>
        <Text dimColor>/okfpm:add · /okfpm:update · /okfpm:verify</Text>
      </Box>
    );
  });
};
