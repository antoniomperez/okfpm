import { posix } from 'node:path';
import { javascript, Project, typescript } from 'projen';
import { ClaudePlugin, ClaudePluginHook } from './claude-plugin';
import { CodeStyle } from './code-style';
import { Vitest } from './vitest';

/**
 * Options for the {@link ClaudeCodeHooksProject}.
 */
export interface ClaudeCodeHooksProjectOptions {
  /**
   * The root project of the monorepo.
   */
  readonly parent: Project;

  /**
   * The plugin that ships the hooks.
   */
  readonly plugin: ClaudePlugin;

  /**
   * Name of the npm package of the CLI the hooks drive, linked from the workspace for the tests.
   */
  readonly cliPackageName: string;

  /**
   * Directory of the project, relative to the root.
   *
   * @default "packages/claude-code-hooks"
   */
  readonly outdir?: string;
}

/**
 * The private workspace package that adapts Claude Code hook events to the public `okfpm`
 * command line interface.
 *
 * It is not published: its single-file bundle is written into the plugin directory, where
 * `hooks/hooks.json` runs it with Node.js. The CLI stays unaware of Claude Code; the adapter only
 * relies on the CLI's commands, exit codes and `--json` output.
 */
export class ClaudeCodeHooksProject extends typescript.TypeScriptProject {
  /**
   * File name of the bundle inside the plugin `hooks/` directory.
   */
  public static readonly BUNDLE_FILE_NAME = 'okfpm-hooks.mjs';

  /**
   * Path of the bundle relative to the plugin root, for the hook commands.
   */
  public readonly pluginBundlePath: string;

  /**
   * The Vitest component of the project.
   */
  public readonly vitest: Vitest;

  /**
   * @param options the project options
   */
  public constructor(options: ClaudeCodeHooksProjectOptions) {
    const outdir = options.outdir ?? 'packages/claude-code-hooks';
    super({
      parent: options.parent,
      outdir,
      name: '@okfpm/claude-code-hooks',
      packageName: '@okfpm/claude-code-hooks',
      description:
        'Claude Code hooks of the okfpm plugin: protect installed OKF bundles and keep them installed and verified.',
      license: 'Apache-2.0',
      defaultReleaseBranch: 'main',
      packageManager: javascript.NodePackageManager.PNPM,
      pnpmVersion: CodeStyle.PNPM_VERSION,
      typescriptVersion: CodeStyle.TYPESCRIPT_VERSION,
      minNodeVersion: CodeStyle.MIN_NODE_VERSION,
      sampleCode: false,
      release: false,
      package: false,
      jest: false,
      typecheckTests: true,
      prettier: true,
      prettierOptions: CodeStyle.prettierOptions,
      devDeps: ['esbuild@^0.28', `${options.cliPackageName}@workspace:*`],
      tsconfig: {
        compilerOptions: {
          module: 'NodeNext',
          moduleResolution: javascript.TypeScriptModuleResolution.NODE_NEXT,
          target: 'ES2023',
          lib: ['es2023'],
          esModuleInterop: true,
          experimentalDecorators: false,
          types: ['node'],
        },
      },
      bundlerOptions: {
        assetsDir: 'assets',
      },
    });
    this.package.addField('private', true);
    this.package.addField('type', 'module');

    const bundle = this.bundler.addBundle('src/main.ts', {
      platform: 'node',
      target: 'node22',
      format: 'esm',
      outfile: ClaudeCodeHooksProject.BUNDLE_FILE_NAME,
      sourcemap: false,
      watchTask: false,
    });
    this.pluginBundlePath = posix.join(
      'hooks',
      ClaudeCodeHooksProject.BUNDLE_FILE_NAME
    );
    const pluginBundle = posix.relative(
      this.outdir,
      posix.join(
        options.parent.outdir,
        options.plugin.directory,
        this.pluginBundlePath
      )
    );
    this.bundler.bundleTask.exec(
      `mkdir -p ${posix.dirname(pluginBundle)} && cp ${bundle.outfile} ${pluginBundle}`
    );

    this.eslint?.addRules({
      'import/no-extraneous-dependencies': [
        'error',
        {
          devDependencies: true,
          optionalDependencies: false,
          peerDependencies: false,
        },
      ],
    });

    this.vitest = new Vitest(this, {
      include: ['test/**/*.test.ts'],
    });
  }

  /**
   * The hook that runs one event handler of the bundle with Node.js, in exec form.
   *
   * @param event the handler name the bundle receives, such as `pre-tool-use`
   * @param options the matcher and the time limit of the hook
   */
  public hook(
    event: string,
    options: Pick<ClaudePluginHook, 'matcher' | 'timeout'> = {}
  ): ClaudePluginHook {
    return {
      ...options,
      command: 'node',
      args: [`\${CLAUDE_PLUGIN_ROOT}/${this.pluginBundlePath}`, event],
    };
  }
}
