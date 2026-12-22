import { beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { MonorepoFixture } from './monorepo-fixture';
import {
  CodeStyle,
  StarlightDocsProject,
  UnifiedRelease,
} from '../../projenrc';

describe('okfpm monorepo synthesis', () => {
  let monorepo: MonorepoFixture;

  beforeAll(() => {
    monorepo = MonorepoFixture.synth('1.4.0', {
      cloudflareWebAnalyticsToken: 'example-token',
    });
  });

  describe('workspace', () => {
    it('keeps the plugins out of the pnpm workspace and the docs in it', () => {
      expect(parse(monorepo.file('pnpm-workspace.yaml')).packages).toEqual([
        'packages/*',
        'docs',
      ]);
    });

    it('makes the root private and builds every package after the components', () => {
      const tasks = monorepo.file('.projen/tasks.json').tasks;
      expect(monorepo.file('package.json').private).toBe(true);
      expect(tasks['post-compile'].steps).toEqual([
        expect.objectContaining({
          exec: 'pnpm --recursive --workspace-concurrency=1 run build',
        }),
        { spawn: 'knowledge:validate' },
      ]);
      expect(tasks.release).toBeUndefined();
    });

    it('lints pull request titles on pull_request, which public repositories allow', () => {
      const workflow = parse(
        monorepo.file('.github/workflows/pull-request-lint.yml')
      );
      expect(Object.keys(workflow.on)).toContain('pull_request');
      expect(workflow.on.pull_request_target).toBeUndefined();
    });
  });

  describe('okfpm package', () => {
    it('is an ESM package with the bundled CLI and library and the shared version', () => {
      const pkg = monorepo.file('packages/cli/package.json');
      expect(pkg).toMatchObject({
        name: 'okfpm',
        version: '1.4.0',
        type: 'module',
        bin: { okfpm: 'assets/bin/okfpm.mjs' },
        exports: {
          '.': {
            types: './lib/index.d.ts',
            import: './assets/index/index.mjs',
          },
        },
        engines: { node: '>= 22.12.0' },
      });
      expect(pkg.dependencies).toBeUndefined();
    });

    it('bundles with esbuild into ESM files that inject the version', () => {
      const tasks = monorepo.file('packages/cli/.projen/tasks.json').tasks;
      const bundle = tasks['bundle:bin'].steps[0].execArgs as string[];
      expect(bundle).toContain('--format=esm');
      expect(bundle).toContain('--define:__OKFPM_VERSION__="1.4.0"');
    });
  });

  describe('Vitest component', () => {
    it('replaces jest with vitest unit and integration projects', () => {
      const tasks = monorepo.file('packages/cli/.projen/tasks.json').tasks;
      expect(tasks.test.steps[0].exec).toBe(
        'vitest run --project unit --coverage --reporter=default --reporter=junit --outputFile.junit=test-reports/unit.xml'
      );
      expect(tasks['test:integration'].steps[0].exec).toContain(
        '--project integration'
      );
      expect(tasks['test:watch'].steps[0].exec).toBe('vitest --project unit');
      expect(
        monorepo.file('packages/cli/package.json').devDependencies
      ).toHaveProperty('vitest');
      expect(
        monorepo.file('packages/cli/package.json').devDependencies
      ).not.toHaveProperty('jest');
    });

    it('runs the end-to-end tests in their own project with a longer timeout', () => {
      const config = monorepo.file('packages/cli/vitest.config.mts') as string;
      expect(config).toContain('"name": "e2e"');
      expect(config).toContain('"test/**/*.e2e.test.ts"');
      expect(config).toContain('"testTimeout": 120000');
      const tasks = monorepo.file('packages/cli/.projen/tasks.json').tasks;
      expect(tasks['test:e2e'].steps[1].exec).toBe(
        'vitest run --project e2e --reporter=default --reporter=junit --outputFile.junit=test-reports/e2e.xml'
      );
    });

    it('adds integration and end-to-end projects only where a component enables them', () => {
      const rootConfig = monorepo.file('vitest.config.mts') as string;
      expect(rootConfig).toContain('"name": "unit"');
      expect(rootConfig).not.toContain('"name": "integration"');
      expect(rootConfig).not.toContain('"name": "e2e"');
      const cliConfig = monorepo.file(
        'packages/cli/vitest.config.mts'
      ) as string;
      expect(cliConfig).toContain('"name": "integration"');
      expect(cliConfig).toContain('"name": "e2e"');
    });

    it('runs the integration and end-to-end tests of the package from the root', () => {
      const tasks = monorepo.file('.projen/tasks.json').tasks;
      expect(tasks['test:integration'].steps).toEqual([
        { exec: 'pnpm --filter okfpm run test:integration', receiveArgs: true },
      ]);
      expect(tasks['test:e2e'].steps).toEqual([
        { exec: 'pnpm --filter okfpm run test:e2e', receiveArgs: true },
      ]);
    });

    it('generates a TypeScript configuration module', () => {
      const config = monorepo.file('packages/cli/vitest.config.mts') as string;
      expect(config.split('\n')[0]).toMatch(/^\/\/ ~~ Generated by projen/);
      expect(config).toContain("import { defineConfig } from 'vitest/config';");
      expect(config).toContain('"name": "integration"');
    });
  });

  describe('okfpm Claude Code plugin', () => {
    it('runs the bundled hooks with Node.js in exec form', () => {
      const file = monorepo.file('plugins/okfpm/hooks/hooks.json');
      expect(file.modules).toEqual(['./okfpm-mod.tsx']);
      expect(
        monorepo.file('plugins/okfpm/.claude-plugin/plugin.json').types
      ).toBe('./types/index.d.ts');
      const hooks = file.hooks;
      expect(Object.keys(hooks)).toEqual([
        'PreToolUse',
        'SessionStart',
        'Stop',
      ]);
      expect(hooks.PreToolUse).toEqual([
        {
          matcher: 'Edit|Write|MultiEdit|NotebookEdit',
          hooks: [
            {
              type: 'command',
              command: 'node',
              args: [
                '${CLAUDE_PLUGIN_ROOT}/hooks/okfpm-hooks.mjs',
                'pre-tool-use',
              ],
              timeout: 10,
            },
          ],
        },
      ]);
      expect(hooks.SessionStart[0].matcher).toBe('startup|resume');
      expect(hooks.Stop).toEqual([
        {
          hooks: [
            {
              type: 'command',
              command: 'node',
              args: ['${CLAUDE_PLUGIN_ROOT}/hooks/okfpm-hooks.mjs', 'stop'],
            },
          ],
        },
      ]);
    });

    it('generates only the configuration of the plugin, never its content', () => {
      const generated = Object.keys(monorepo.files).filter((path) =>
        path.startsWith('plugins/okfpm/')
      );
      expect(generated.sort()).toEqual([
        'plugins/okfpm/.claude-plugin/plugin.json',
        'plugins/okfpm/hooks/hooks.json',
        'plugins/okfpm/package.json',
      ]);
    });

    it('links the locally built CLI into the plugin for a local marketplace', () => {
      const task = monorepo.file('.projen/tasks.json').tasks['plugin:link'];
      expect(task.steps.map((step: { exec: string }) => step.exec)).toEqual([
        'pnpm --filter okfpm run test:e2e:prepare',
        'npm install --prefix plugins/okfpm --no-save --no-package-lock --no-audit --no-fund --offline packages/cli/dist/js/okfpm-1.4.0.tgz',
      ]);
      expect(monorepo.file('.gitignore')).toContain(
        '/plugins/okfpm/node_modules/'
      );
    });

    it('bundles the hooks from a private workspace package into the plugin', () => {
      const manifest = monorepo.file('packages/claude-code-hooks/package.json');
      expect(manifest).toMatchObject({
        name: '@okfpm/claude-code-hooks',
        private: true,
        type: 'module',
      });
      expect(manifest.devDependencies.okfpm).toBe('workspace:*');
      expect(manifest.dependencies ?? {}).toEqual({});
      const bundle = monorepo.file(
        'packages/claude-code-hooks/.projen/tasks.json'
      ).tasks.bundle;
      expect(bundle.steps.at(-1).exec).toBe(
        'mkdir -p ../../plugins/okfpm/hooks && cp assets/main/okfpm-hooks.mjs ../../plugins/okfpm/hooks/okfpm-hooks.mjs'
      );
    });

    it('validates the marketplace and the plugin with Claude Code', () => {
      const tasks = monorepo.file('.projen/tasks.json').tasks;
      expect(
        tasks['plugin:validate'].steps.map(
          (step: { exec: string }) => step.exec
        )
      ).toEqual([
        'claude plugin validate .',
        'claude plugin validate plugins/okfpm',
        'claude plugin test plugins/okfpm',
      ]);
      const steps = parse(monorepo.file('.github/workflows/plugins.yml')).jobs
        .validate.steps as { run?: string }[];
      expect(steps.map((step) => step.run).filter(Boolean)).toEqual([
        'npm install --global @anthropic-ai/claude-code',
        'claude plugin validate .',
        'claude plugin validate plugins/okfpm',
        'claude plugin test plugins/okfpm',
      ]);
    });
  });

  describe('Claude Code marketplace', () => {
    it('lists the plugin and allows the cross-marketplace dependency', () => {
      expect(monorepo.file('.claude-plugin/marketplace.json')).toEqual({
        name: 'okfpm',
        owner: { name: 'example' },
        metadata: { description: 'Marketplace', version: '1.4.0' },
        allowCrossMarketplaceDependenciesOn: ['open-knowledge-format'],
        plugins: [
          { name: 'okfpm', source: './plugins/okfpm', description: 'Plugin' },
        ],
      });
    });

    it('versions the plugin manifest and pins the CLI exactly', () => {
      expect(
        monorepo.file('plugins/okfpm/.claude-plugin/plugin.json')
      ).toMatchObject({
        name: 'okfpm',
        version: '1.4.0',
        dependencies: [{ name: 'okf', marketplace: 'open-knowledge-format' }],
      });
      expect(monorepo.file('plugins/okfpm/package.json').dependencies).toEqual({
        okfpm: '1.4.0',
      });
    });

    it('marks only the npm manifest of the plugin as generated', () => {
      expect(monorepo.file('plugins/okfpm/package.json')['//']).toMatch(
        /Generated by projen/
      );
      expect(
        monorepo.file('plugins/okfpm/.claude-plugin/plugin.json')['//']
      ).toBeUndefined();
      expect(
        monorepo.file('.claude-plugin/marketplace.json')['//']
      ).toBeUndefined();
    });
  });

  describe('UnifiedRelease component', () => {
    it('runs every release step in one job, in order', () => {
      const workflow = parse(monorepo.file('.github/workflows/release.yml'));
      expect(Object.keys(workflow.jobs)).toEqual([
        'release',
        'knowledge',
        'docs',
      ]);
      const job = workflow.jobs.release;
      expect(job.permissions).toEqual({
        contents: 'write',
        'id-token': 'write',
      });
      const names = job.steps.map((step: { name: string }) => step.name);
      const order = [
        'Bump version',
        'Check for a new version',
        'Synchronize version',
        'Build',
        'Publish npm packages',
        'Lock plugin dependencies',
        'Commit, tag and push',
        'Create GitHub release',
      ];
      const indices = order.map((name) => names.indexOf(name));
      expect(indices.every((index) => index >= 0)).toBe(true);
      expect(indices).toEqual([...indices].sort((left, right) => left - right));
    });

    it('skips publishing on a dry run and pushes the commit and tag atomically', () => {
      const steps = parse(monorepo.file('.github/workflows/release.yml')).jobs
        .release.steps;
      const publish = steps.find(
        (step: { name: string }) => step.name === 'Publish npm packages'
      );
      const push = steps.find(
        (step: { name: string }) => step.name === 'Commit, tag and push'
      );
      expect(publish.if).toContain('!inputs.dry_run');
      expect(push.run).toContain(
        'git push --atomic origin HEAD:main "refs/tags/$TAG"'
      );
    });

    it('publishes only versions that are not on npm yet, with provenance', () => {
      const tasks = monorepo.file('.projen/tasks.json').tasks;
      const step = tasks['release:publish'].steps[0].exec as string;
      expect(step).toContain('npm view "okfpm@$VERSION" version');
      expect(step).toContain(
        'npm publish "packages/cli/dist/js/okfpm-$VERSION.tgz" --provenance --access public'
      );
      expect(tasks['release:shrinkwrap'].steps[0].cwd).toBe('plugins/okfpm');
    });

    it('runs the publish and shrinkwrap tasks with bash, which their shell syntax needs', () => {
      const tasks = monorepo.file('.projen/tasks.json').tasks;
      expect(tasks['release:publish'].shell).toEqual(['bash', '-c']);
      expect(tasks['release:shrinkwrap'].shell).toEqual(['bash', '-c']);
    });

    it('waits about ten minutes for npm to serve the new version before locking the plugin', () => {
      const tasks = monorepo.file('.projen/tasks.json').tasks;
      const step = tasks['release:shrinkwrap'].steps[0].exec as string;
      expect(step.startsWith('for attempt in $(seq 1 40); do')).toBe(true);
      expect(step).toContain('sleep 15');
      expect(step).toContain(
        '{ [ ! -f package-lock.json ] || mv -f package-lock.json npm-shrinkwrap.json; }'
      );
      expect(step).not.toContain('npm shrinkwrap');
      expect(
        UnifiedRelease.NPM_WAIT_ATTEMPTS *
          UnifiedRelease.NPM_WAIT_INTERVAL_SECONDS
      ).toBe(600);
    });

    it('bumps only release candidates of the configured major version', () => {
      const bump = monorepo.file('.projen/tasks.json').tasks.bump;
      expect(bump.env).toMatchObject({ MAJOR: '1', PRERELEASE: 'rc' });
    });

    it('publishes a pre-release to the next dist-tag and a stable version to latest', () => {
      const tasks = monorepo.file('.projen/tasks.json').tasks;
      const step = tasks['release:publish'].steps[0].exec as string;
      expect(step).toContain(
        `case "$VERSION" in *-*) DIST_TAG=${UnifiedRelease.PRERELEASE_DIST_TAG} ;; *) DIST_TAG=latest ;; esac`
      );
      expect(step).toContain('--tag "$DIST_TAG"');
    });

    it('marks the GitHub release of a pre-release as a pre-release', () => {
      const steps = parse(monorepo.file('.github/workflows/release.yml')).jobs
        .release.steps;
      const release = steps.find(
        (step: { name: string }) => step.name === 'Create GitHub release'
      );
      expect(release.run).toContain(
        'case "$TAG" in *-*) PRERELEASE=--prerelease ;; *) PRERELEASE= ;; esac'
      );
      expect(release.run).toContain('--verify-tag $PRERELEASE');
    });
  });

  describe('StarlightDocsProject', () => {
    it('is a private package with the Starlight site and its Node.js floor', () => {
      const pkg = monorepo.file('docs/package.json');
      expect(pkg).toMatchObject({
        name: '@okfpm/docs',
        private: true,
        type: 'module',
        engines: { node: `>= ${CodeStyle.DOCS_MIN_NODE_VERSION}` },
      });
      expect(Object.keys(pkg.devDependencies)).toEqual(
        expect.arrayContaining(['astro', '@astrojs/starlight', 'okfpm'])
      );
      expect(pkg.devDependencies.okfpm).toBe('workspace:*');
    });

    it('counts visits with Cloudflare Web Analytics when it has a token', () => {
      const config = monorepo.file('docs/astro.config.mjs') as string;
      const head = config
        .split('\n')
        .find((line) => line.trim().startsWith('head: '));
      expect(head).toBeDefined();
      expect(
        JSON.parse(
          head!
            .trim()
            .replace(/^head: /, '')
            .replace(/,$/, '')
        )
      ).toEqual([
        {
          tag: 'script',
          attrs: {
            type: 'module',
            src: StarlightDocsProject.CLOUDFLARE_WEB_ANALYTICS_BEACON,
            'data-cf-beacon': '{"token":"example-token"}',
          },
        },
      ]);
    });

    it('loads nothing from third parties without an analytics token', () => {
      const config = MonorepoFixture.synth('1.4.0').file(
        'docs/astro.config.mjs'
      ) as string;
      expect(config).not.toContain('head:');
      expect(config).not.toContain('cloudflareinsights');
    });

    it('serves one unversioned site under its base path', () => {
      const config = monorepo.file('docs/astro.config.mjs') as string;
      expect(config).toContain('base: "/okfpm",');
      expect(config).not.toContain('process.env');
      expect(config).not.toContain('components:');
      expect(config).toContain(
        'sidebar: [{"label":"Guides","items":[{"autogenerate":{"directory":"guides"}}]}],'
      );
      expect(config).toContain(
        'editLink: { baseUrl: "https://github.com/example/okfpm/edit/main/docs/" },'
      );
    });

    it('generates the command reference and release notes, builds the site and checks its links on every build', () => {
      const tasks = monorepo.file('docs/.projen/tasks.json').tasks;
      expect(tasks['post-compile'].steps).toEqual([
        { spawn: 'docs:cli' },
        { spawn: 'docs:releases' },
        { spawn: 'site:build' },
      ]);
      expect(tasks['docs:releases'].steps[0].exec).toBe(
        'node lib/release-notes-main.js https://github.com/example/okfpm src/content/docs/releases/index.md'
      );
      expect(monorepo.file('docs/.gitignore')).toContain(
        '/src/content/docs/releases/'
      );
      expect(tasks['docs:cli'].steps[0].exec).toBe(
        'node lib/cli-reference-main.js ../packages/cli/assets/bin/okfpm.mjs src/content/docs/reference/cli.md'
      );
      expect(tasks['site:build'].steps).toEqual([
        { exec: 'astro build' },
        { exec: 'node lib/check-links-main.js dist /okfpm/' },
      ]);
      expect(tasks['publish:version']).toBeUndefined();
      expect(
        monorepo.file('.projen/tasks.json').tasks['docs:dev'].steps[0].exec
      ).toBe('pnpm --filter @okfpm/docs run dev');
    });
  });

  describe('KnowledgeBundles component', () => {
    it('validates every bundle of knowledge/ strictly with the bundled CLI on every build', () => {
      const tasks = monorepo.file('.projen/tasks.json').tasks;
      expect(tasks['knowledge:validate'].steps).toEqual([
        {
          exec: 'node packages/cli/assets/bin/okfpm.mjs validate knowledge/notes --strict',
        },
        {
          exec: 'node packages/cli/assets/bin/okfpm.mjs validate knowledge/okfpm --strict',
        },
      ]);
    });

    it('fails a pull request with a concept that no person has reviewed', () => {
      const tasks = monorepo.file('.projen/tasks.json').tasks;
      expect(tasks['knowledge:review'].steps).toEqual([
        {
          exec: 'node packages/cli/assets/bin/okfpm.mjs validate knowledge/notes --strict --require-reviewed',
        },
        {
          exec: 'node packages/cli/assets/bin/okfpm.mjs validate knowledge/okfpm --strict --require-reviewed',
        },
      ]);
      expect(tasks['post-compile'].steps).not.toContainEqual({
        spawn: 'knowledge:review',
      });
      const workflow = parse(monorepo.file('.github/workflows/knowledge.yml'));
      expect(workflow.on.pull_request).toBeDefined();
      expect(workflow.on.pull_request.paths).toBeUndefined();
      const job = workflow.jobs.review;
      expect(job.name).toBe('Every concept is reviewed');
      expect(job.permissions).toEqual({ contents: 'read' });
      expect(
        job.steps.map((step: { run?: string }) => step.run).filter(Boolean)
      ).toEqual([
        'pnpm install --frozen-lockfile',
        'pnpm exec projen bundle',
        'pnpm exec projen knowledge:review',
      ]);
    });

    it('publishes only the bundles that name their repository after a release', () => {
      const job = parse(monorepo.file('.github/workflows/release.yml')).jobs
        .knowledge;
      expect(job.needs).toBe('release');
      expect(job.if).toBe("needs.release.outputs.published == 'true'");
      expect(job.permissions).toEqual({ contents: 'read', packages: 'write' });
      const names = job.steps.map((step: { name: string }) => step.name);
      expect(names).toContain('Wait until npm serves okfpm');
      const wait = job.steps.find(
        (step: { name: string }) => step.name === 'Wait until npm serves okfpm'
      );
      expect(wait.run).toContain(UnifiedRelease.NPM_WAIT_LOOP);
      expect(
        names.filter((name: string) => name.startsWith('Publish'))
      ).toEqual(['Publish knowledge/okfpm/']);
      const publish = job.steps.find(
        (step: { name: string }) => step.name === 'Publish knowledge/okfpm/'
      );
      expect(publish.env).toMatchObject({
        TAG: '${{ needs.release.outputs.tag }}',
        OKFPM_REGISTRY_HOST: 'ghcr.io',
        OKFPM_REGISTRY_PASSWORD: '${{ secrets.GITHUB_TOKEN }}',
      });
      expect(publish.run).toContain(
        'npx --yes "okfpm@$VERSION" push knowledge/okfpm --tag "$VERSION" --strict --require-reviewed'
      );
    });
  });

  describe('DocsPublishing component', () => {
    it('deploys the documentation of a release to GitHub Pages after it was published', () => {
      const workflow = parse(monorepo.file('.github/workflows/release.yml'));
      expect(workflow.jobs.release.outputs).toEqual({
        tag: '${{ steps.check.outputs.tag }}',
        published: '${{ steps.publication.outputs.published }}',
      });
      const job = workflow.jobs.docs;
      expect(job.needs).toBe('release');
      expect(job.if).toBe("needs.release.outputs.published == 'true'");
      expect(job.permissions).toEqual({
        contents: 'read',
        pages: 'write',
        'id-token': 'write',
      });
      expect(job.environment).toEqual({
        name: 'github-pages',
        url: '${{ steps.deployment.outputs.page_url }}',
      });
      expect(job.concurrency).toBe('docs-pages');
      expect(job.steps[0].with).toEqual({
        ref: '${{ needs.release.outputs.tag }}',
        'fetch-depth': 0,
      });
      expect(
        job.steps.map(
          (step: { uses?: string; run?: string }) => step.uses ?? step.run
        )
      ).toEqual(
        expect.arrayContaining([
          'pnpm exec projen bundle',
          'pnpm exec projen compile && pnpm exec projen post-compile',
          'actions/configure-pages@v6.0.0',
          'actions/upload-pages-artifact@v5.0.1',
          'actions/deploy-pages@v5.0.1',
        ])
      );
      const upload = job.steps.find(
        (step: { name: string }) => step.name === 'Upload the site'
      );
      expect(upload.with.path).toBe('docs/dist');
    });

    it('deploys the documentation of any tag or branch on demand', () => {
      const workflow = parse(monorepo.file('.github/workflows/docs.yml'));
      expect(workflow.on.workflow_dispatch.inputs.ref.required).toBe(true);
      expect(workflow.jobs.docs.steps[0].with.ref).toBe('${{ inputs.ref }}');
      const names = workflow.jobs.docs.steps.map(
        (step: { name: string }) => step.name
      );
      expect(names).not.toContain('Push gh-pages');
    });
  });

  describe('IntegrationTests component', () => {
    it('starts a registry and runs the integration tests against it', () => {
      const job = parse(monorepo.file('.github/workflows/integration.yml')).jobs
        .integration;
      expect(job.env.OKFPM_TEST_REGISTRY).toBe('localhost:5050');
      expect(
        job.steps.map((step: { run?: string }) => step.run).filter(Boolean)
      ).toEqual([
        'pnpm install --frozen-lockfile',
        'pnpm exec projen registry:start',
        'pnpm exec projen bundle',
        'pnpm exec projen test:integration',
      ]);
    });
  });

  describe('EndToEndTests component', () => {
    it('builds the release tarball before the end-to-end tests', () => {
      const tasks = monorepo.file('packages/cli/.projen/tasks.json').tasks;
      expect(tasks['test:e2e'].steps[0]).toEqual({ spawn: 'test:e2e:prepare' });
      expect(tasks['test:e2e:prepare'].steps).toEqual([
        { spawn: 'pre-compile' },
        { spawn: 'compile' },
        { spawn: 'post-compile' },
        { spawn: 'package' },
      ]);
    });

    it('builds once and runs the tests on the oldest supported and the newest Node.js', () => {
      const job = parse(monorepo.file('.github/workflows/e2e.yml')).jobs.e2e;
      expect(job.strategy).toEqual({
        'fail-fast': false,
        matrix: { node: ['22.12.0', '24'] },
      });
      const steps = job.steps as {
        name: string;
        run?: string;
        uses?: string;
        if?: string;
        with?: Record<string, string>;
      }[];
      const nodeSetups = steps.filter((step) =>
        step.uses?.startsWith('actions/setup-node')
      );
      expect(nodeSetups.map((step) => step.with?.['node-version'])).toEqual([
        '22',
        '${{ matrix.node }}',
      ]);
      expect(steps.map((step) => step.run).filter(Boolean)).toEqual([
        'pnpm install --frozen-lockfile',
        'pnpm exec projen test:e2e:prepare',
        'node_modules/.bin/vitest run --project e2e --reporter=default --reporter=junit --outputFile.junit=test-reports/e2e.xml --reporter=github-actions',
      ]);
      const upload = steps.find((step) =>
        step.uses?.startsWith('actions/upload-artifact')
      );
      expect(upload?.if).toBe('always()');
      expect(upload?.with?.path).toBe('packages/cli/test-reports');
    });
  });
});
