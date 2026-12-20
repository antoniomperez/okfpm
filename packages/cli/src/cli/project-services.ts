import { resolve } from 'node:path';
import { Output } from './output.js';
import { ConnectionOptions, RegistryServices } from './registry-services.js';
import { BlobCache } from '../project/blob-cache.js';
import { OkfLayout } from '../project/okf-layout.js';
import {
  InstallReport,
  ProjectInstaller,
} from '../project/project-installer.js';

/**
 * Options shared by the commands that work on a consumer project.
 */
export interface ProjectOptions extends ConnectionOptions {
  /**
   * Root directory of the project.
   */
  readonly cwd?: string;
}

/**
 * Creates the project installer of each command and reports what it did.
 */
export class ProjectServices {
  /**
   * @param registries creates the registry-backed services
   * @param cache caches downloaded archives
   * @param output where install reports are written
   */
  public constructor(
    private readonly registries: RegistryServices,
    private readonly cache: BlobCache,
    private readonly output: Output
  ) {}

  /**
   * Creates the installer of a project.
   *
   * @param options the project and connection options
   */
  public installer(options: ProjectOptions = {}): ProjectInstaller {
    return new ProjectInstaller(
      new OkfLayout(resolve(options.cwd ?? '.')),
      this.registries.client(options),
      this.registries.fetcher(options),
      this.cache
    );
  }

  /**
   * Reports what an install changed.
   *
   * @param report the install report
   */
  public report(report: InstallReport): void {
    for (const bundle of report.installed) {
      this.output.info(`+ ${bundle}`);
    }
    for (const bundle of report.removed) {
      this.output.info(`- ${bundle}`);
    }
    if (report.installed.length === 0 && report.removed.length === 0) {
      this.output.info(`Up to date (${report.unchanged.length} bundle(s)).`);
    }
  }
}
