// src/okf-project.ts
import { existsSync } from "node:fs";
import { isAbsolute, join, resolve, sep } from "node:path";
var OkfProject = class _OkfProject {
  constructor(root) {
    this.root = root;
  }
  root;
  /**
   * Name of the directory okfpm installs bundles into.
   */
  static DIRECTORY = ".okf";
  /**
   * Name of the okfpm manifest inside {@link OkfProject.DIRECTORY}.
   */
  static MANIFEST = "okfpm.yaml";
  /**
   * Returns the project rooted at a directory, if okfpm manages it.
   *
   * @param directory the candidate project root
   */
  static at(directory) {
    if (!directory) {
      return void 0;
    }
    const root = resolve(directory);
    return existsSync(join(root, _OkfProject.DIRECTORY, _OkfProject.MANIFEST)) ? new _OkfProject(root) : void 0;
  }
  /**
   * Returns the installed bundle a file belongs to, if any: the file must sit below
   * `.okf/<bundle>/` of a directory okfpm manages.
   *
   * @param file the file, absolute or relative to `cwd`
   * @param cwd the directory relative paths start from
   */
  static managedBundleOf(file, cwd) {
    const absolute = isAbsolute(file) ? resolve(file) : resolve(cwd, file);
    const segments = absolute.split(sep);
    for (let index = segments.length - 3; index >= 0; index--) {
      if (segments[index] !== _OkfProject.DIRECTORY) {
        continue;
      }
      const project = _OkfProject.at(segments.slice(0, index).join(sep) || sep);
      if (project) {
        return { project, bundle: segments[index + 1] };
      }
    }
    return void 0;
  }
  /**
   * The `.okf` directory of the project.
   */
  get directory() {
    return join(this.root, _OkfProject.DIRECTORY);
  }
};

// src/handlers/hook-handler.ts
var HookHandler = class {
};

// src/handlers/pre-tool-use-handler.ts
var PreToolUseHandler = class _PreToolUseHandler extends HookHandler {
  /**
   * Tools that write files, which the hook applies to.
   */
  static FILE_TOOLS = [
    "Edit",
    "Write",
    "MultiEdit",
    "NotebookEdit"
  ];
  /**
   * {@inheritDoc HookHandler.name}
   */
  name = "pre-tool-use";
  /**
   * {@inheritDoc HookHandler.handle}
   */
  handle(input) {
    const file = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
    if (!file || !_PreToolUseHandler.FILE_TOOLS.includes(input.tool_name ?? "")) {
      return Promise.resolve(void 0);
    }
    const managed = OkfProject.managedBundleOf(
      file,
      input.cwd ?? process.cwd()
    );
    if (!managed) {
      return Promise.resolve(void 0);
    }
    const bundle = `${OkfProject.DIRECTORY}/${managed.bundle}/`;
    return Promise.resolve({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: [
          `${bundle} is an OKF bundle installed by okfpm: a read-only copy whose source of truth is the registry recorded in ${OkfProject.DIRECTORY}/okfpm.lock.`,
          "Do not edit it. Make the change in the repository that publishes the bundle, or run `okfpm update` to install a newer version."
        ].join(" ")
      }
    });
  }
};

// src/handlers/session-start-handler.ts
var SessionStartHandler = class _SessionStartHandler extends HookHandler {
  /**
   * @param cli runs the okfpm command line interface
   * @param environment the environment, whose `CLAUDE_PROJECT_DIR` is the session directory
   */
  constructor(cli, environment = process.env) {
    super();
    this.cli = cli;
    this.environment = environment;
  }
  cli;
  environment;
  static names(value) {
    return Array.isArray(value) ? value.filter((name) => typeof name === "string") : [];
  }
  /**
   * {@inheritDoc HookHandler.name}
   */
  name = "session-start";
  /**
   * {@inheritDoc HookHandler.handle}
   */
  async handle(input) {
    const project = OkfProject.at(
      this.environment.CLAUDE_PROJECT_DIR ?? input.cwd
    );
    if (!project) {
      return void 0;
    }
    if (!this.cli.available) {
      return this.context(
        "This repository installs OKF bundles with okfpm, but the okfpm command line interface is not available, so the bundles in .okf/ may be missing. Tell the user to install Node.js 22.12 or later and okfpm (`npm install --global okfpm`), then run `okfpm install`."
      );
    }
    const result = await this.cli.run(
      ["install", "--frozen-lockfile", "--json"],
      project.root
    );
    if (result.exitCode !== 0) {
      return this.context(
        `okfpm could not install the OKF bundles of this repository: ${result.error ?? "unknown error"}. Tell the user before relying on .okf/, and never edit the files under .okf/<bundle>/.`
      );
    }
    const bundles = [
      ..._SessionStartHandler.names(result.document?.installed),
      ..._SessionStartHandler.names(result.document?.unchanged)
    ];
    if (bundles.length === 0) {
      return void 0;
    }
    return this.context(
      `OKF bundles installed by okfpm from .okf/okfpm.lock: ${bundles.join(", ")}. Start from .okf/index.md. The files under .okf/<bundle>/ are read-only copies: never edit them.`
    );
  }
  context(text) {
    return {
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: text
      }
    };
  }
};

// src/handlers/stop-handler.ts
var StopHandler = class _StopHandler extends HookHandler {
  /**
   * @param cli runs the okfpm command line interface
   * @param environment the environment, whose `CLAUDE_PROJECT_DIR` is the session directory
   */
  constructor(cli, environment = process.env) {
    super();
    this.cli = cli;
    this.environment = environment;
  }
  cli;
  environment;
  static problems(value) {
    return Array.isArray(value) ? value.filter(
      (problem) => typeof problem === "object" && problem !== null && typeof problem.name === "string" && typeof problem.message === "string"
    ) : [];
  }
  /**
   * {@inheritDoc HookHandler.name}
   */
  name = "stop";
  /**
   * {@inheritDoc HookHandler.handle}
   */
  async handle(input) {
    const project = OkfProject.at(
      this.environment.CLAUDE_PROJECT_DIR ?? input.cwd
    );
    if (!project || !this.cli.available) {
      return void 0;
    }
    const result = await this.cli.run(["verify", "--json"], project.root);
    const problems = _StopHandler.problems(result.document?.problems);
    if (result.exitCode === 0 || problems.length === 0) {
      return result.exitCode === 0 ? void 0 : {
        systemMessage: `okfpm could not verify the OKF bundles: ${result.error ?? "unknown error"}`
      };
    }
    const details = problems.flatMap((problem) => [
      `- ${OkfProject.DIRECTORY}/${problem.name} ${problem.message}`,
      ...Object.entries(problem.changes ?? {}).flatMap(
        ([kind, paths]) => paths.map((path) => `  ${kind}: ${path}`)
      )
    ]);
    if (input.stop_hook_active) {
      return {
        systemMessage: [
          "The installed OKF bundles still do not match .okf/okfpm.lock:",
          ...details,
          "Run `okfpm install --force` to restore them."
        ].join("\n")
      };
    }
    return {
      decision: "block",
      reason: [
        "The installed OKF bundles no longer match .okf/okfpm.lock:",
        ...details,
        "They are read-only copies whose source of truth is their registry. Restore them with `okfpm install --force`, which discards the local changes, and make any change to a bundle in the repository that publishes it."
      ].join("\n")
    };
  }
};

// src/okfpm-cli.ts
import { execFile } from "node:child_process";
import { existsSync as existsSync2 } from "node:fs";
import { join as join2 } from "node:path";
var ProcessOkfpmCli = class _ProcessOkfpmCli {
  /**
   * @param executable the program to run
   * @param prefix the arguments that come before the okfpm arguments
   * @param environment the environment of the child process
   */
  constructor(executable, prefix, environment) {
    this.executable = executable;
    this.prefix = prefix;
    this.environment = environment;
  }
  executable;
  prefix;
  environment;
  /**
   * Path of the CLI entry point inside the okfpm npm package.
   */
  static PACKAGE_ENTRY_POINT = join2(
    "node_modules",
    "okfpm",
    "assets",
    "bin",
    "okfpm.mjs"
  );
  /**
   * Creates the CLI runner for an environment.
   *
   * @param environment the environment, whose `CLAUDE_PLUGIN_ROOT` points to the plugin directory
   */
  static fromEnvironment(environment = process.env) {
    const pluginRoot = environment.CLAUDE_PLUGIN_ROOT;
    const entryPoint = pluginRoot ? join2(pluginRoot, _ProcessOkfpmCli.PACKAGE_ENTRY_POINT) : void 0;
    return entryPoint && existsSync2(entryPoint) ? new _ProcessOkfpmCli(process.execPath, [entryPoint], environment) : new _ProcessOkfpmCli("okfpm", [], environment);
  }
  static parse(stdout) {
    try {
      const value = JSON.parse(stdout);
      return typeof value === "object" && value !== null ? value : void 0;
    } catch {
      return void 0;
    }
  }
  static lastError(stderr) {
    const lines = stderr.split("\n").filter((line) => line.startsWith("error: ")).map((line) => line.slice("error: ".length));
    return lines.at(-1);
  }
  /**
   * {@inheritDoc OkfpmCli.available}
   */
  get available() {
    return this.prefix.length > 0 || this.onPath();
  }
  /**
   * {@inheritDoc OkfpmCli.run}
   */
  run(args, cwd) {
    return new Promise((resolve2) => {
      execFile(
        this.executable,
        [...this.prefix, ...args],
        { cwd, env: this.environment, maxBuffer: 16 * 1024 * 1024 },
        (error, stdout, stderr) => {
          const code = error?.code;
          resolve2({
            exitCode: error ? typeof code === "number" ? code : 127 : 0,
            document: _ProcessOkfpmCli.parse(stdout),
            error: error ? _ProcessOkfpmCli.lastError(stderr) ?? error.message : void 0
          });
        }
      );
    });
  }
  onPath() {
    const separator = process.platform === "win32" ? ";" : ":";
    const names = process.platform === "win32" ? [`${this.executable}.cmd`, `${this.executable}.exe`] : [this.executable];
    return (this.environment.PATH ?? "").split(separator).some(
      (directory) => names.some((name) => existsSync2(join2(directory, name)))
    );
  }
};

// src/hook-application.ts
var HookApplication = class _HookApplication {
  /**
   * @param handlers the handlers, by event name
   */
  constructor(handlers) {
    this.handlers = handlers;
  }
  handlers;
  /**
   * Builds the application with the handlers of every supported event.
   *
   * @param cli runs the okfpm command line interface
   * @param environment the environment of the hook process
   */
  static create(cli = ProcessOkfpmCli.fromEnvironment(), environment = process.env) {
    return new _HookApplication([
      new PreToolUseHandler(),
      new SessionStartHandler(cli, environment),
      new StopHandler(cli, environment)
    ]);
  }
  static parse(stdin) {
    const value = stdin.trim() === "" ? {} : JSON.parse(stdin);
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error("the hook input is not a JSON object");
    }
    return value;
  }
  /**
   * Runs the handler of an event.
   *
   * @param event the event name, such as `pre-tool-use`
   * @param stdin the JSON input Claude Code sent
   * @param streams where to write the output
   * @returns the exit code
   */
  async run(event, stdin, streams) {
    const handler = this.handlers.find((candidate) => candidate.name === event);
    if (!handler) {
      streams.stderr.write(
        `okfpm hooks: unknown event "${event ?? ""}"; expected one of ${this.handlers.map((candidate) => candidate.name).join(", ")}.
`
      );
      return 1;
    }
    try {
      const output = await handler.handle(_HookApplication.parse(stdin));
      if (output) {
        streams.stdout.write(`${JSON.stringify(output)}
`);
      }
      return 0;
    } catch (error) {
      streams.stderr.write(
        `okfpm hooks: ${error instanceof Error ? error.message : String(error)}
`
      );
      return 1;
    }
  }
};

// src/standard-input.ts
var StandardInput = class {
  /**
   * @param stream the stream to read, usually `process.stdin`
   */
  constructor(stream) {
    this.stream = stream;
  }
  stream;
  /**
   * Reads the stream until it ends.
   *
   * @returns the text received, decoded as UTF-8
   */
  async read() {
    const chunks = [];
    for await (const chunk of this.stream) {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
  }
};

// src/main.ts
process.exitCode = await HookApplication.create().run(
  process.argv[2],
  await new StandardInput(process.stdin).read(),
  { stdout: process.stdout, stderr: process.stderr }
);
