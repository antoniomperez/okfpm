import { writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { Command } from 'commander';
import { BundleSource } from '../bundle-source.js';
import { OkfpmCommand } from '../okfpm-command.js';
import { Output } from '../output.js';

/**
 * Options of the {@link PackCommand}.
 */
export interface PackOptions {
  /**
   * Path of the archive to write.
   */
  readonly output?: string;

  /**
   * Fail when the bundle has validation problems.
   */
  readonly strict?: boolean;
}

/**
 * `okfpm pack [directory]`: packs a bundle into a deterministic `.tgz` archive.
 */
export class PackCommand extends OkfpmCommand<PackOptions> {
  /**
   * {@inheritDoc OkfpmCommand.name}
   */
  public readonly name = 'pack';

  /**
   * {@inheritDoc OkfpmCommand.description}
   */
  public readonly description =
    'Pack a bundle into a deterministic .tgz archive';

  /**
   * @param output where the command reports to the user
   * @param source reads, validates and packs the bundle
   */
  public constructor(
    output: Output,
    private readonly source: BundleSource
  ) {
    super(output);
  }

  /**
   * {@inheritDoc OkfpmCommand.configure}
   */
  protected configure(command: Command): void {
    command
      .argument('[directory]', 'bundle root directory', '.')
      .option(
        '-o, --output <file>',
        'archive to write (default: <directory name>.okf.tgz)'
      )
      .option('--strict', 'fail when the bundle has validation problems');
  }

  /**
   * {@inheritDoc OkfpmCommand.execute}
   */
  protected async execute(
    args: readonly (string | undefined)[],
    options: PackOptions
  ): Promise<void> {
    const directory = args[0] ?? '.';
    const packed = await this.source.pack(directory, {
      strict: options.strict,
    });
    const target = options.output ?? `${basename(resolve(directory))}.okf.tgz`;
    await writeFile(target, packed.archive);
    this.output.info(
      `${target} ${packed.digest.toString()} (${packed.bundle.size} files, ${packed.size} bytes)`
    );
  }
}
