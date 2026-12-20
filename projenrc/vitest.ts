import { Component, FileBase, IResolver, Project, Task } from 'projen';
import { NodeProject } from 'projen/lib/javascript';

/**
 * Options for the {@link Vitest} component.
 */
export interface VitestOptions {
  /**
   * Semver range of `vitest` and `@vitest/coverage-v8` to install.
   *
   * @default "^5"
   */
  readonly version?: string;

  /**
   * Collect V8 coverage when running the unit test task.
   *
   * @default true
   */
  readonly coverage?: boolean;

  /**
   * Directory where coverage reports are written.
   *
   * @default "coverage"
   */
  readonly coverageDirectory?: string;

  /**
   * Glob patterns of the unit test files.
   *
   * @default ["test/**\/*.test.ts"]
   */
  readonly include?: string[];

  /**
   * Glob patterns of the integration test files, run by `test:integration` and excluded from `test`.
   *
   * @default ["test/**\/*.integration.test.ts"]
   */
  readonly integrationInclude?: string[];

  /**
   * Inject `describe`, `it`, `expect` and `vi` as globals.
   *
   * @default false
   */
  readonly globals?: boolean;

  /**
   * Write JUnit XML reports to `test-reports/`.
   *
   * @default true
   */
  readonly junitReporter?: boolean;

  /**
   * Name of the generated configuration file.
   *
   * @default "vitest.config.mts"
   */
  readonly configFileName?: string;

  /**
   * Directory whose TypeScript files are measured for coverage.
   *
   * @default "src"
   */
  readonly sourceDirectory?: string;
}

/**
 * Replaces Jest with Vitest in a Node project.
 *
 * It installs Vitest, generates its configuration with a `unit` and an `integration` project,
 * rewires the `test` task to run the unit project and adds `test:watch`, `test:update`
 * and `test:integration` tasks.
 */
export class Vitest extends Component {
  /**
   * Name of the Vitest project that holds the unit tests.
   */
  public static readonly UNIT_PROJECT = 'unit';

  /**
   * Name of the Vitest project that holds the integration tests.
   */
  public static readonly INTEGRATION_PROJECT = 'integration';

  /**
   * Directory where JUnit reports are written.
   */
  public static readonly REPORTS_DIRECTORY = 'test-reports';

  /**
   * Returns the Vitest component of a project, if it has one.
   *
   * @param project the project to inspect
   */
  public static of(project: NodeProject): Vitest | undefined {
    return project.components.find(
      (component): component is Vitest => component instanceof Vitest
    );
  }

  /**
   * The generated Vitest configuration file.
   */
  public readonly configFile: VitestConfigFile;

  /**
   * Task that runs the unit tests in watch mode.
   */
  public readonly watchTask: Task;

  /**
   * Task that runs the unit tests and updates their snapshots.
   */
  public readonly updateTask: Task;

  /**
   * Task that runs the integration tests.
   */
  public readonly integrationTask: Task;

  private readonly version: string;
  private readonly coverage: boolean;
  private readonly coverageDirectory: string;
  private readonly include: string[];
  private readonly integrationInclude: string[];
  private readonly globals: boolean;
  private readonly junitReporter: boolean;
  private readonly sourceDirectory: string;

  /**
   * @param project the Node project to configure, which must have Jest disabled
   * @param options the component options
   */
  public constructor(project: NodeProject, options: VitestOptions = {}) {
    super(project);
    if (project.jest) {
      throw new Error(
        'Vitest cannot be added to a project with Jest enabled: set "jest: false".'
      );
    }
    this.version = options.version ?? '^5';
    this.coverage = options.coverage ?? true;
    this.coverageDirectory = options.coverageDirectory ?? 'coverage';
    this.include = options.include ?? ['test/**/*.test.ts'];
    this.integrationInclude = options.integrationInclude ?? [
      'test/**/*.integration.test.ts',
    ];
    this.globals = options.globals ?? false;
    this.junitReporter = options.junitReporter ?? true;
    this.sourceDirectory = options.sourceDirectory ?? 'src';

    project.addDevDeps(`vitest@${this.version}`);
    if (this.coverage) {
      project.addDevDeps(`@vitest/coverage-v8@${this.version}`);
    }

    const configFileName = options.configFileName ?? 'vitest.config.mts';
    this.configFile = new VitestConfigFile(
      project,
      configFileName,
      this.renderConfig()
    );

    this.configureTestTask(project);
    this.watchTask = project.addTask('test:watch', {
      description: 'Run the unit tests in watch mode',
      exec: `vitest --project ${Vitest.UNIT_PROJECT}`,
      receiveArgs: true,
    });
    this.updateTask = project.addTask('test:update', {
      description: 'Run the unit tests and update their snapshots',
      exec: `vitest run --project ${Vitest.UNIT_PROJECT} --update`,
      receiveArgs: true,
    });
    this.integrationTask = project.addTask('test:integration', {
      description: 'Run the integration tests',
      exec: this.runCommand(Vitest.INTEGRATION_PROJECT, false),
      receiveArgs: true,
    });

    project.gitignore.exclude(
      `/${this.coverageDirectory}/`,
      `/${Vitest.REPORTS_DIRECTORY}/`
    );
    project.npmignore?.exclude(
      `/${this.coverageDirectory}/`,
      `/${Vitest.REPORTS_DIRECTORY}/`,
      `/${configFileName}`
    );
  }

  private configureTestTask(project: NodeProject): void {
    project.testTask.reset();
    project.testTask.exec(this.runCommand(Vitest.UNIT_PROJECT, this.coverage), {
      receiveArgs: true,
    });
    const eslint = project.tasks.tryFind('eslint');
    if (eslint) {
      project.testTask.spawn(eslint);
    }
  }

  private runCommand(vitestProject: string, coverage: boolean): string {
    const args = ['vitest', 'run', '--project', vitestProject];
    if (coverage) {
      args.push('--coverage');
    }
    if (this.junitReporter) {
      args.push(
        '--reporter=default',
        '--reporter=junit',
        `--outputFile.junit=${Vitest.REPORTS_DIRECTORY}/${vitestProject}.xml`
      );
    }
    return args.join(' ');
  }

  private renderConfig(): Record<string, unknown> {
    const exclude = ['node_modules/**', 'lib/**', 'dist/**'];
    const config = {
      test: {
        globals: this.globals,
        passWithNoTests: true,
        coverage: {
          provider: 'v8',
          reportsDirectory: this.coverageDirectory,
          reporter: ['text', 'lcov', 'cobertura'],
          include: [`${this.sourceDirectory}/**/*.ts`],
        },
        projects: [
          {
            extends: true,
            test: {
              name: Vitest.UNIT_PROJECT,
              include: this.include,
              exclude: [...exclude, ...this.integrationInclude],
            },
          },
          {
            extends: true,
            test: {
              name: Vitest.INTEGRATION_PROJECT,
              include: this.integrationInclude,
              exclude,
            },
          },
        ],
      },
    };
    return config;
  }
}

/**
 * The generated `vitest.config.mts`, a TypeScript module that exports the Vitest configuration.
 */
export class VitestConfigFile extends FileBase {
  /**
   * @param project the project that owns the file
   * @param filePath path of the file, relative to the project
   * @param config the Vitest configuration object
   */
  public constructor(
    project: Project,
    filePath: string,
    private readonly config: Record<string, unknown>
  ) {
    super(project, filePath, { readonly: true, marker: true });
  }

  /**
   * Renders the configuration module.
   *
   * @param resolver resolves lazy values of the configuration
   */
  protected synthesizeContent(resolver: IResolver): string {
    const config = resolver.resolve(this.config) as Record<string, unknown>;
    return [
      `// ${this.marker}`,
      "import { defineConfig } from 'vitest/config';",
      '',
      `export default defineConfig(${JSON.stringify(config, undefined, 2)});`,
      '',
    ].join('\n');
  }
}
