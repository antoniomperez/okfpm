import { posix } from 'node:path';
import { javascript, Project, SourceCode, Task, typescript } from 'projen';
import { PROJEN_MARKER } from 'projen/lib/common';
import { CodeStyle } from './code-style';
import { Vitest } from './vitest';

/**
 * A group of the sidebar, generated from the pages of one content directory.
 */
export interface StarlightSidebarGroup {
  /**
   * The label of the group.
   */
  readonly label: string;

  /**
   * The directory under `src/content/docs/` whose pages the group lists.
   */
  readonly directory: string;
}

/**
 * Options for the {@link StarlightDocsProject}.
 */
export interface StarlightDocsProjectOptions {
  /**
   * The root project of the monorepo.
   */
  readonly parent: Project;

  /**
   * The project of the CLI whose `--help` output the command reference is generated from.
   */
  readonly cli: javascript.NodeProject;

  /**
   * The path of the bundled CLI executable, relative to the CLI project.
   */
  readonly cliExecutable: string;

  /**
   * The title of the site.
   */
  readonly title: string;

  /**
   * The description of the site, used in its metadata.
   */
  readonly description: string;

  /**
   * The origin the site is served from, such as `https://owner.github.io`.
   */
  readonly site: string;

  /**
   * The path every version of the site is served under, such as `/okfpm`.
   */
  readonly basePath: string;

  /**
   * The URL of the repository, for the GitHub link and the edit links.
   */
  readonly repository: string;

  /**
   * The groups of the sidebar, in order.
   */
  readonly sidebar: readonly StarlightSidebarGroup[];

  /**
   * The lowest Node.js version Astro supports.
   */
  readonly minNodeVersion: string;

  /**
   * Directory of the project, relative to the root.
   *
   * @default "docs"
   */
  readonly outdir?: string;
}

/**
 * The private workspace package of the documentation site, built with Astro Starlight.
 *
 * projen owns its configuration: `package.json`, `astro.config.mjs`, `src/content.config.ts` and
 * the tasks. The pages are written by hand in `src/content/docs/`, except the command reference,
 * which `docs:cli` generates from the `--help` output of the bundled CLI on every build. The
 * TypeScript in `tools/` generates that reference and publishes a version of the site.
 */
export class StarlightDocsProject extends typescript.TypeScriptProject {
  /**
   * Directory of the pages, relative to the project.
   */
  public static readonly CONTENT_DIRECTORY = 'src/content/docs';

  /**
   * Path of the generated command reference, relative to the content directory.
   */
  public static readonly CLI_REFERENCE = 'reference/cli.md';

  /**
   * Environment variable with the base path of a build, such as `/okfpm/1.3/`.
   */
  public static readonly BASE_VARIABLE = 'OKFPM_DOCS_BASE';

  /**
   * Environment variable with the output directory of a build.
   */
  public static readonly OUT_DIR_VARIABLE = 'OKFPM_DOCS_OUT_DIR';

  /**
   * Environment variable with the documented version, read by the version selector.
   */
  public static readonly VERSION_VARIABLE = 'PUBLIC_OKFPM_DOCS_VERSION';

  /**
   * Task that generates the command reference.
   */
  public readonly cliReferenceTask: Task;

  /**
   * Task that builds the site with Astro.
   */
  public readonly siteBuildTask: Task;

  /**
   * Task that serves the site locally while it is edited.
   */
  public readonly devTask: Task;

  /**
   * Task that builds one version of the site and publishes it into a `gh-pages` checkout.
   */
  public readonly publishVersionTask: Task;

  /**
   * The origin the site is served from.
   */
  public readonly site: string;

  /**
   * The path every version of the site is served under.
   */
  public readonly basePath: string;

  /**
   * The Vitest component of the project.
   */
  public readonly vitest: Vitest;

  /**
   * @param options the project options
   */
  public constructor(options: StarlightDocsProjectOptions) {
    const outdir = options.outdir ?? 'docs';
    super({
      parent: options.parent,
      outdir,
      name: '@okfpm/docs',
      packageName: '@okfpm/docs',
      description: `Documentation site of ${options.title}, built with Astro Starlight.`,
      license: 'Apache-2.0',
      defaultReleaseBranch: 'main',
      packageManager: javascript.NodePackageManager.PNPM,
      pnpmVersion: CodeStyle.PNPM_VERSION,
      typescriptVersion: CodeStyle.TYPESCRIPT_VERSION,
      minNodeVersion: options.minNodeVersion,
      srcdir: 'tools',
      libdir: 'lib',
      sampleCode: false,
      release: false,
      package: false,
      jest: false,
      typecheckTests: true,
      prettier: true,
      prettierOptions: CodeStyle.prettierOptions,
      devDeps: [
        'astro@^7.5',
        '@astrojs/starlight@^0.43',
        `${options.cli.package.packageName}@workspace:*`,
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
      gitignore: ['/dist/', '/.astro/'],
    });
    this.site = options.site;
    this.basePath = options.basePath.replace(/\/+$/, '');
    this.package.addField('private', true);
    this.package.addField('type', 'module');

    this.writeAstroConfig(options);
    this.writeContentConfig();

    const executable = posix.relative(
      this.outdir,
      posix.join(options.cli.outdir, options.cliExecutable)
    );
    this.cliReferenceTask = this.addTask('docs:cli', {
      description: `Generate ${StarlightDocsProject.CLI_REFERENCE} from the --help output of the bundled CLI`,
      exec: `node ${this.libdir}/cli-reference-main.js ${executable} ${posix.join(StarlightDocsProject.CONTENT_DIRECTORY, StarlightDocsProject.CLI_REFERENCE)}`,
    });
    this.siteBuildTask = this.addTask('site:build', {
      description:
        'Build the documentation site with Astro and check that every internal link resolves',
    });
    this.siteBuildTask.exec('astro build');
    this.siteBuildTask.exec(`node ${this.libdir}/check-links-main.js dist /`);
    this.devTask = this.addTask('dev', {
      description:
        'Serve the documentation site locally and reload it on every change',
      exec: 'astro dev',
    });
    this.addTask('preview', {
      description: 'Serve the built documentation site locally',
      exec: 'astro preview',
    });
    this.publishVersionTask = this.addTask('publish:version', {
      description:
        'Build the version of version.json and publish it into the gh-pages checkout given by OKFPM_PAGES_DIRECTORY',
      exec: `node ${this.libdir}/publish-main.js ${posix.join(posix.relative(this.outdir, options.parent.outdir), 'version.json')} ${this.basePath}`,
    });
    options.parent.addTask('docs:dev', {
      description:
        'Serve the documentation site locally and reload it on every change',
      exec: `pnpm --filter ${this.package.packageName} run ${this.devTask.name}`,
    });
    this.postCompileTask.spawn(this.cliReferenceTask);
    this.postCompileTask.spawn(this.siteBuildTask);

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
      sourceDirectory: this.srcdir,
    });
  }

  private writeAstroConfig(options: StarlightDocsProjectOptions): void {
    const repository = options.repository.replace(/\/+$/, '');
    const sidebar = options.sidebar.map((group) => ({
      label: group.label,
      items: [{ autogenerate: { directory: group.directory } }],
    }));
    const file = new SourceCode(this, 'astro.config.mjs');
    file.line(`// ${PROJEN_MARKER}`);
    file.line("import { defineConfig } from 'astro/config';");
    file.line("import starlight from '@astrojs/starlight';");
    file.line();
    file.open('export default defineConfig({');
    file.line(`site: ${JSON.stringify(options.site)},`);
    file.line(
      `base: process.env.${StarlightDocsProject.BASE_VARIABLE} ?? '/',`
    );
    file.line(
      `outDir: process.env.${StarlightDocsProject.OUT_DIR_VARIABLE} ?? './dist',`
    );
    file.open('integrations: [');
    file.open('starlight({');
    file.line(`title: ${JSON.stringify(options.title)},`);
    file.line(`description: ${JSON.stringify(options.description)},`);
    file.line(
      `social: [{ icon: 'github', label: 'GitHub', href: ${JSON.stringify(repository)} }],`
    );
    file.line(
      `editLink: { baseUrl: ${JSON.stringify(`${repository}/edit/main/${posix.relative(options.parent.outdir, this.outdir)}/`)} },`
    );
    file.line(
      "components: { SocialIcons: './src/components/SocialIcons.astro' },"
    );
    file.line(`sidebar: ${JSON.stringify(sidebar)},`);
    file.close('}),');
    file.close('],');
    file.close('});');
  }

  private writeContentConfig(): void {
    const file = new SourceCode(this, 'src/content.config.ts');
    file.line(`// ${PROJEN_MARKER}`);
    file.line("import { defineCollection } from 'astro:content';");
    file.line("import { docsLoader } from '@astrojs/starlight/loaders';");
    file.line("import { docsSchema } from '@astrojs/starlight/schema';");
    file.line();
    file.line(
      'export const collections = { docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }) };'
    );
  }
}
