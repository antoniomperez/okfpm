import { BundleArchive } from '../bundle/bundle-archive.js';
import { BundleReader } from '../bundle/bundle-reader.js';
import { BundleValidator } from '../bundle/bundle-validator.js';
import { BundleWriter } from '../bundle/bundle-writer.js';
import { FrontmatterParser } from '../bundle/frontmatter.js';
import {
  ChainCredentialProvider,
  DockerConfigCredentialProvider,
  EnvironmentCredentialProvider,
} from '../oci/credentials.js';
import { FetchFunction } from '../oci/registry-authenticator.js';
import { BlobCache } from '../project/blob-cache.js';
import { OkfpmVersion } from '../version.js';
import { BundleSource } from './bundle-source.js';
import { Cli } from './cli.js';
import { AddCommand } from './commands/add-command.js';
import { InitCommand } from './commands/init-command.js';
import { InspectCommand } from './commands/inspect-command.js';
import { InstallCommand } from './commands/install-command.js';
import { ListCommand } from './commands/list-command.js';
import { OutdatedCommand } from './commands/outdated-command.js';
import { PackCommand } from './commands/pack-command.js';
import { PullCommand } from './commands/pull-command.js';
import { PushCommand } from './commands/push-command.js';
import { RemoveCommand } from './commands/remove-command.js';
import { UpdateCommand } from './commands/update-command.js';
import { ValidateCommand } from './commands/validate-command.js';
import { VerifyCommand } from './commands/verify-command.js';
import { ConsoleOutput, Output } from './output.js';
import { ProjectServices } from './project-services.js';
import { RegistryServices } from './registry-services.js';

/**
 * Dependencies of the application that can be replaced, for instance in tests.
 */
export interface ApplicationDependencies {
  /**
   * Where the commands report to the user.
   */
  readonly output?: Output;

  /**
   * Environment variables.
   */
  readonly environment?: NodeJS.ProcessEnv;

  /**
   * Performs HTTP requests.
   */
  readonly fetchFunction?: FetchFunction;
}

/**
 * The composition root: builds every service and command of the command line interface.
 */
export class Application {
  /**
   * Builds the command line program.
   *
   * @param dependencies the dependencies to replace
   */
  public static create(dependencies: ApplicationDependencies = {}): Cli {
    const output = dependencies.output ?? new ConsoleOutput();
    const environment = dependencies.environment ?? process.env;
    const parser = new FrontmatterParser();
    const reader = new BundleReader();
    const validator = new BundleValidator(parser);
    const archive = new BundleArchive();
    const source = new BundleSource(reader, validator, archive, output);
    const credentials = new ChainCredentialProvider([
      new EnvironmentCredentialProvider(environment),
      new DockerConfigCredentialProvider(
        DockerConfigCredentialProvider.defaultConfigPath(environment)
      ),
    ]);
    const registries = new RegistryServices(
      credentials,
      dependencies.fetchFunction ?? fetch
    );
    const projects = new ProjectServices(
      registries,
      new BlobCache(BlobCache.defaultDirectory(environment)),
      output
    );
    return new Cli(
      [
        new ValidateCommand(output, reader, validator),
        new PackCommand(output, source),
        new PushCommand(output, source, registries),
        new PullCommand(output, registries, new BundleWriter()),
        new InspectCommand(output, registries),
        new InitCommand(output, projects),
        new AddCommand(output, projects),
        new RemoveCommand(output, projects),
        new InstallCommand(output, projects),
        new UpdateCommand(output, projects),
        new OutdatedCommand(output, projects),
        new ListCommand(output, projects),
        new VerifyCommand(output, projects),
      ],
      output,
      OkfpmVersion.current
    );
  }
}
