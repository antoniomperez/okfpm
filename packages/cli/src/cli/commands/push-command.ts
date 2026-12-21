import { Command } from 'commander';
import { BundleMetadata } from '../../bundle/bundle-metadata.js';
import { OkfpmError } from '../../errors/okfpm-error.js';
import { OciReference } from '../../oci/oci-reference.js';
import { BundleSource } from '../bundle-source.js';
import { OkfpmCommand } from '../okfpm-command.js';
import { Output } from '../output.js';
import { RegistryServices } from '../registry-services.js';

/**
 * Options of the {@link PushCommand}.
 */
export interface PushOptions {
  /**
   * Tag to publish under, overriding the tag of the reference.
   */
  readonly tag?: string;

  /**
   * Fail when the bundle has validation problems.
   */
  readonly strict?: boolean;

  /**
   * Fail when a concept is not human-reviewed.
   */
  readonly requireReviewed?: boolean;

  /**
   * Use plain HTTP instead of HTTPS.
   */
  readonly plainHttp?: boolean;
}

/**
 * `okfpm push [directory] [reference]`: packs a bundle and publishes it to an OCI registry.
 */
export class PushCommand extends OkfpmCommand<PushOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'push';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description =
    'Pack a bundle and publish it to an OCI registry';

  /**
   * @param output where the command reports to the user
   * @param source reads, validates and packs the bundle
   * @param registries creates the bundle publisher
   */
  public constructor(
    output: Output,
    private readonly source: BundleSource,
    private readonly registries: RegistryServices
  ) {
    super(output);
  }

  /**
   * {@inheritDoc OkfpmCommand.configure}
   */
  protected configure(command: Command): void {
    command
      .argument('[directory]', 'bundle root directory', '.')
      .argument(
        '[reference]',
        `OCI reference such as ghcr.io/acme/runbooks:1.2.0 (default: "${BundleMetadata.REPOSITORY_KEY}" of index.md)`
      )
      .option('-t, --tag <tag>', 'tag to publish under')
      .option('--strict', 'fail when the bundle has validation problems')
      .option(
        '--require-reviewed',
        'fail when a concept has no current verification by a human: actor'
      )
      .option('--plain-http', 'use plain HTTP instead of HTTPS');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    args: readonly (string | undefined)[],
    options: PushOptions
  ): Promise<void> {
    const packed = await this.source.pack(args[0] ?? '.', {
      strict: options.strict,
      requireReviewed: options.requireReviewed,
      warnUnreviewed: true,
    });
    const reference = this.resolveReference(
      args[1],
      BundleMetadata.of(packed.bundle),
      options.tag
    );
    const result = await this.registries
      .publisher(options)
      .publish(packed, reference);
    this.output.info(`Pushed ${result.reference.toString()}`);
  }

  private resolveReference(
    argument: string | undefined,
    metadata: BundleMetadata,
    tag: string | undefined
  ): OciReference {
    const source = argument ?? metadata.repository;
    if (!source) {
      throw new OkfpmError(
        `Give a reference or set "${BundleMetadata.REPOSITORY_KEY}" in the frontmatter of index.md.`
      );
    }
    const parsed = OciReference.parse(source);
    const reference = tag ? parsed.withTag(tag) : parsed;
    if (!reference.tag) {
      throw new OkfpmError(
        `${reference.toString()} has no tag: give one in the reference or with --tag.`
      );
    }
    return reference;
  }
}
