import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * A user name and password, or token, that authenticates against a registry.
 */
export interface RegistryCredential {
  /**
   * The user name.
   */
  readonly username: string;

  /**
   * The password or token.
   */
  readonly password: string;
}

/**
 * Finds the credential to use for a registry.
 */
export interface CredentialProvider {
  /**
   * Finds the credential of a registry.
   *
   * @param registry the registry host as written in references, such as `ghcr.io`
   */
  find(registry: string): Promise<RegistryCredential | undefined>;
}

/**
 * Reads a credential from the `OKFPM_REGISTRY_HOST`, `OKFPM_REGISTRY_USERNAME` and
 * `OKFPM_REGISTRY_PASSWORD` environment variables, which is the usual way to authenticate in CI.
 * The credential is only used for the registry named by `OKFPM_REGISTRY_HOST`.
 */
export class EnvironmentCredentialProvider implements CredentialProvider {
  /**
   * @param environment the environment variables to read
   */
  public constructor(
    private readonly environment: NodeJS.ProcessEnv = process.env
  ) {}

  /**
   * {@inheritDoc CredentialProvider.find}
   */
  public async find(registry: string): Promise<RegistryCredential | undefined> {
    const host = this.environment.OKFPM_REGISTRY_HOST;
    const password = this.environment.OKFPM_REGISTRY_PASSWORD;
    if (!host || !password || host !== registry) {
      return undefined;
    }
    return {
      username: this.environment.OKFPM_REGISTRY_USERNAME ?? 'okfpm',
      password,
    };
  }
}

/**
 * Runs Docker credential helpers, the `docker-credential-<name>` programs.
 */
export class CredentialHelperRunner {
  /**
   * Asks a credential helper for the credential of a registry.
   *
   * @param helper the helper name, such as `gcloud` or `osxkeychain`
   * @param serverUrl the registry key the helper stores the credential under
   */
  public get(
    helper: string,
    serverUrl: string
  ): Promise<RegistryCredential | undefined> {
    return new Promise((resolvePromise, reject) => {
      const child = spawn(`docker-credential-${helper}`, ['get'], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let output = '';
      child.stdout.on(
        'data',
        (chunk: Buffer) => (output += chunk.toString('utf8'))
      );
      child.on('error', () =>
        reject(
          new OkfpmError(
            `The credential helper docker-credential-${helper} is not installed.`
          )
        )
      );
      child.on('close', (code) => {
        if (code !== 0) {
          resolvePromise(undefined);
          return;
        }
        try {
          const parsed = JSON.parse(output) as {
            Username?: string;
            Secret?: string;
          };
          resolvePromise(
            parsed.Secret
              ? { username: parsed.Username ?? '', password: parsed.Secret }
              : undefined
          );
        } catch {
          resolvePromise(undefined);
        }
      });
      child.stdin.end(serverUrl);
    });
  }
}

/**
 * Reads credentials the way the Docker CLI stores them: per-registry credential helpers,
 * the default credential store and the `auths` section of `config.json`.
 */
export class DockerConfigCredentialProvider implements CredentialProvider {
  /**
   * Path of the Docker configuration file for an environment.
   *
   * @param environment the environment variables to read
   */
  public static defaultConfigPath(
    environment: NodeJS.ProcessEnv = process.env
  ): string {
    return join(
      environment.DOCKER_CONFIG ?? join(homedir(), '.docker'),
      'config.json'
    );
  }

  private static readonly DOCKER_HUB_KEY = 'https://index.docker.io/v1/';

  /**
   * @param configPath path of the Docker `config.json`
   * @param helpers runs credential helpers
   */
  public constructor(
    private readonly configPath: string = DockerConfigCredentialProvider.defaultConfigPath(),
    private readonly helpers: CredentialHelperRunner = new CredentialHelperRunner()
  ) {}

  /**
   * {@inheritDoc CredentialProvider.find}
   */
  public async find(registry: string): Promise<RegistryCredential | undefined> {
    const config = await this.readConfig();
    if (!config) {
      return undefined;
    }
    const keys = this.keysFor(registry);
    for (const key of keys) {
      const helper = config.credHelpers?.[key];
      if (helper) {
        return this.helpers.get(helper, key);
      }
    }
    for (const key of keys) {
      const auth = this.findAuth(config.auths ?? {}, key);
      if (auth?.auth) {
        const decoded = Buffer.from(auth.auth, 'base64').toString('utf8');
        const separator = decoded.indexOf(':');
        if (separator !== -1) {
          return {
            username: decoded.slice(0, separator),
            password: decoded.slice(separator + 1),
          };
        }
      }
    }
    if (config.credsStore) {
      for (const key of keys) {
        const credential = await this.helpers
          .get(config.credsStore, key)
          .catch(() => undefined);
        if (credential) {
          return credential;
        }
      }
    }
    return undefined;
  }

  private keysFor(registry: string): string[] {
    return registry === 'docker.io'
      ? [
          DockerConfigCredentialProvider.DOCKER_HUB_KEY,
          'docker.io',
          'index.docker.io',
          'registry-1.docker.io',
        ]
      : [registry, `https://${registry}`];
  }

  private findAuth(
    auths: Record<string, { auth?: string }>,
    key: string
  ): { auth?: string } | undefined {
    return auths[key] ?? auths[`${key}/`];
  }

  private async readConfig(): Promise<DockerConfig | undefined> {
    try {
      return JSON.parse(
        await readFile(this.configPath, 'utf8')
      ) as DockerConfig;
    } catch {
      return undefined;
    }
  }
}

/**
 * Asks several providers in order and returns the first credential found.
 */
export class ChainCredentialProvider implements CredentialProvider {
  /**
   * @param providers the providers, in order of preference
   */
  public constructor(
    private readonly providers: readonly CredentialProvider[]
  ) {}

  /**
   * {@inheritDoc CredentialProvider.find}
   */
  public async find(registry: string): Promise<RegistryCredential | undefined> {
    for (const provider of this.providers) {
      const credential = await provider.find(registry);
      if (credential) {
        return credential;
      }
    }
    return undefined;
  }
}

/**
 * The parts of the Docker `config.json` that hold credentials.
 */
interface DockerConfig {
  readonly auths?: Record<string, { auth?: string }>;
  readonly credHelpers?: Record<string, string>;
  readonly credsStore?: string;
}
