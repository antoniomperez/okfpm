import { javascript, Project, typescript } from 'projen';
import { CodeStyle } from './code-style';
import { ReleaseVersion } from './release-version';
import { Vitest } from './vitest';

/**
 * Options for the {@link OkfpmCliProject}.
 */
export interface OkfpmCliProjectOptions {
  /**
   * The root project of the monorepo.
   */
  readonly parent: Project;

  /**
   * The shared release version.
   */
  readonly version: ReleaseVersion;

  /**
   * Directory of the project, relative to the root.
   *
   * @default "packages/cli"
   */
  readonly outdir?: string;

  /**
   * Source repository URL.
   */
  readonly repository?: string;

  /**
   * URL of the documentation, the `homepage` of the package.
   */
  readonly homepage?: string;
}

/**
 * The `okfpm` npm package: an ESM command line interface bundled into a single file
 * with no runtime dependencies, plus a bundled library entry point with its type declarations.
 */
export class OkfpmCliProject extends typescript.TypeScriptProject {
  /**
   * Path of the bundled command line entry point, relative to the project directory.
   */
  public readonly cliBundle: string;

  /**
   * Path of the bundled library entry point, relative to the project directory.
   */
  public readonly libraryBundle: string;

  /**
   * The Vitest component of the project.
   */
  public readonly vitest: Vitest;

  /**
   * @param options the project options
   */
  public constructor(options: OkfpmCliProjectOptions) {
    super({
      parent: options.parent,
      outdir: options.outdir ?? 'packages/cli',
      name: 'okfpm',
      packageName: 'okfpm',
      description:
        'Package manager for Open Knowledge Format (OKF) bundles: pack them into OCI artifacts, publish them to any OCI registry and install them into your repositories.',
      keywords: [
        'okf',
        'open-knowledge-format',
        'okf-bundle',
        'package-manager',
        'cli',
        'oci',
        'oci-registry',
        'oci-artifact',
        'bundle',
        'registry',
      ],
      license: 'Apache-2.0',
      repository: options.repository,
      homepage: options.homepage,
      defaultReleaseBranch: 'main',
      packageManager: javascript.NodePackageManager.PNPM,
      pnpmVersion: CodeStyle.PNPM_VERSION,
      typescriptVersion: CodeStyle.TYPESCRIPT_VERSION,
      minNodeVersion: CodeStyle.MIN_NODE_VERSION,
      sampleCode: false,
      release: false,
      jest: false,
      typecheckTests: true,
      prettier: true,
      prettierOptions: CodeStyle.prettierOptions,
      devDeps: [
        'commander@^14',
        'yaml@^2',
        'semver@^7',
        '@types/semver@^7',
        'esbuild@^0.28',
      ],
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

    this.package.addVersion(options.version.value);
    this.package.addField('type', 'module');

    const cli = this.bundler.addBundle('src/bin.ts', {
      platform: 'node',
      target: 'node22',
      format: 'esm',
      outfile: 'okfpm.mjs',
      executable: true,
      sourcemap: false,
      watchTask: false,
      define: { __OKFPM_VERSION__: JSON.stringify(options.version.value) },
      banner: [
        '#!/usr/bin/env node',
        "import { createRequire as __okfpmCreateRequire } from 'node:module';",
        'const require = __okfpmCreateRequire(import.meta.url);',
      ].join('\n'),
    });
    const library = this.bundler.addBundle('src/index.ts', {
      platform: 'node',
      target: 'node22',
      format: 'esm',
      outfile: 'index.mjs',
      sourcemap: false,
      watchTask: false,
      define: { __OKFPM_VERSION__: JSON.stringify(options.version.value) },
      banner: [
        "import { createRequire as __okfpmCreateRequire } from 'node:module';",
        'const require = __okfpmCreateRequire(import.meta.url);',
      ].join('\n'),
    });
    this.cliBundle = cli.outfile;
    this.libraryBundle = library.outfile;

    this.package.addBin({ okfpm: this.cliBundle });
    this.package.addField('main', this.libraryBundle);
    this.package.addField('module', this.libraryBundle);
    this.package.addField('types', 'lib/index.d.ts');
    this.package.addField('exports', {
      '.': {
        types: './lib/index.d.ts',
        import: `./${this.libraryBundle}`,
      },
      './package.json': './package.json',
    });
    this.package.addField('files', ['assets', 'lib/**/*.d.ts']);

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
      integrationInclude: ['test/**/*.integration.test.ts'],
    });
  }
}
