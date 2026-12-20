import { Command } from 'commander';
import { OciReference } from '../../oci/oci-reference.js';
import { JsonReport } from '../json-report.js';
import { OkfpmCommand } from '../okfpm-command.js';
import { Output } from '../output.js';
import { RegistryServices } from '../registry-services.js';

/**
 * Options of the {@link InspectCommand}.
 */
export interface InspectOptions {
  /**
   * Print the manifest as JSON.
   */
  readonly json?: boolean;

  /**
   * Use plain HTTP instead of HTTPS.
   */
  readonly plainHttp?: boolean;
}

/**
 * `okfpm inspect <reference>`: shows the metadata of a published bundle without downloading it.
 */
export class InspectCommand extends OkfpmCommand<InspectOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'inspect';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description =
    'Show the metadata of a published bundle without downloading it';

  /**
   * @param output where the command reports to the user
   * @param registries creates the bundle fetcher
   */
  public constructor(
    output: Output,
    private readonly registries: RegistryServices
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
      .option('--json', 'print the manifest as JSON')
      .option('--plain-http', 'use plain HTTP instead of HTTPS');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    args: readonly (string | undefined)[],
    options: InspectOptions
  ): Promise<void> {
    const reference = OciReference.parse(args[0]!);
    const manifest = await this.registries.fetcher(options).inspect(reference);
    if (options.json) {
      this.output.json(
        JsonReport.document({
          reference: reference.withDigest(manifest.digest).toString(),
          manifest: manifest.document,
        })
      );
      return;
    }
    const layer = manifest.bundleLayer;
    this.output.info(
      `Reference: ${reference.withDigest(manifest.digest).toString()}`
    );
    this.output.info(`Artifact type: ${manifest.artifactType}`);
    this.output.info(`Bundle layer: ${layer.digest} (${layer.size} bytes)`);
    for (const [key, value] of Object.entries(manifest.annotations).sort()) {
      this.output.info(`${key}: ${value}`);
    }
  }
}
