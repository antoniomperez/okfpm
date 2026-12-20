import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

/**
 * Runs the bundled `okfpm` executable produced by the build.
 */
export class BundledCli {
  /**
   * Path of the bundled executable.
   */
  public static readonly PATH = resolve(
    import.meta.dirname,
    '../../assets/bin/okfpm.mjs'
  );

  /**
   * Whether the executable has been built.
   */
  public static get isBuilt(): boolean {
    return existsSync(BundledCli.PATH);
  }

  /**
   * Runs the executable with isolated Docker credentials and a private cache.
   *
   * @param args the command line arguments
   */
  public static exec(
    ...args: string[]
  ): Promise<{ stdout: string; stderr: string }> {
    return BundledCli.execFileAsync(
      process.execPath,
      [BundledCli.PATH, ...args],
      {
        env: {
          ...process.env,
          DOCKER_CONFIG: '/nonexistent',
          OKFPM_CACHE_DIR: join(tmpdir(), 'okfpm-integration-cache'),
        },
      }
    );
  }

  private static readonly execFileAsync = promisify(execFile);
}
