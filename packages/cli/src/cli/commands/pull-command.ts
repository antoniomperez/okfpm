import { Command } from 'commander';
import { BundleWriter } from '../../bundle/bundle-writer.js';
import { OciReference } from '../../oci/oci-reference.js';
import { OkfpmCommand } from '../okfpm-command.js';
import { Output } from '../output.js';
import { RegistryServices } from '../registry-services.js';

/**
 * Options of the {@link PullCommand}.
 */
export interface PullOptions {
  /**
   * Replace the content of a directory that is not empty.
   */
  readonly force?: boolean;

  /**
   * Use plain HTTP instead of HTTPS.
   */
  readonly plainHttp?: boolean;
}

/**
 * `okfpm pull <reference> [directory]`: downloads a bundle and extracts it.
 */
export class PullCommand extends OkfpmCommand<PullOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'pull';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description =
    'Download a bundle from an OCI registry and extract it';

  /**
   * @param output where the command reports to the user
   * @param registries creates the bundle fetcher
   * @param writer writes the bundle files
   */
  public constructor(
    output: Output,
    private readonly registries: RegistryServices,
    private readonly writer: BundleWriter
  ) {
    super(output);
  }

  /**
   * {@inheritDoc OkfpmCommand.configure}
   */
  protected configure(command: Command): void {
    command
      .argument(
        '<reference>',
        'OCI reference such as ghcr.io/acme/runbooks:1.2.0'
      )
      .argument(
        '[directory]',
        'directory to extract into (default: the repository name)'
      )
      .option(
        '-f, --force',
        'replace the content of a directory that is not empty'
      )
      .option('--plain-http', 'use plain HTTP instead of HTTPS');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    args: readonly (string | undefined)[],
    options: PullOptions
  ): Promise<void> {
    const reference = OciReference.parse(args[0]!);
    const directory = args[1] ?? reference.repository.split('/').pop()!;
    const fetched = await this.registries.fetcher(options).fetch(reference);
    await this.writer.write(fetched.bundle, directory, {
      force: options.force,
    });
    this.output.info(
      `Pulled ${fetched.reference.toString()} into ${directory} (${fetched.bundle.size} files)`
    );
  }
}
