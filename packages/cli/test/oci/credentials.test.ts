import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ChainCredentialProvider,
  CredentialHelperRunner,
  DockerConfigCredentialProvider,
  EnvironmentCredentialProvider,
  RegistryCredential,
} from '../../src/oci/credentials.js';

class StubHelperRunner extends CredentialHelperRunner {
  public readonly calls: string[] = [];

  public override async get(
    helper: string,
    serverUrl: string
  ): Promise<RegistryCredential | undefined> {
    this.calls.push(`${helper} ${serverUrl}`);
    return { username: 'oauth2accesstoken', password: `${helper}-secret` };
  }
}

describe('EnvironmentCredentialProvider', () => {
  it('only answers for the configured host', async () => {
    const provider = new EnvironmentCredentialProvider({
      OKFPM_REGISTRY_HOST: 'ghcr.io',
      OKFPM_REGISTRY_USERNAME: 'bot',
      OKFPM_REGISTRY_PASSWORD: 'secret',
    });
    expect(await provider.find('ghcr.io')).toEqual({
      username: 'bot',
      password: 'secret',
    });
    expect(await provider.find('evil.example.com')).toBeUndefined();
  });
});

describe('DockerConfigCredentialProvider', () => {
  let directory: string;
  let configPath: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'okfpm-docker-'));
    configPath = join(directory, 'config.json');
  });

  afterEach(async () => rm(directory, { recursive: true, force: true }));

  it('decodes inline auths', async () => {
    await writeFile(
      configPath,
      JSON.stringify({
        auths: {
          'ghcr.io': { auth: Buffer.from('me:pat').toString('base64') },
        },
      })
    );
    expect(
      await new DockerConfigCredentialProvider(
        configPath,
        new StubHelperRunner()
      ).find('ghcr.io')
    ).toEqual({
      username: 'me',
      password: 'pat',
    });
  });

  it('prefers a per-registry credential helper', async () => {
    await writeFile(
      configPath,
      JSON.stringify({
        credHelpers: { 'europe-docker.pkg.dev': 'gcloud' },
        credsStore: 'desktop',
      })
    );
    const helpers = new StubHelperRunner();
    const credential = await new DockerConfigCredentialProvider(
      configPath,
      helpers
    ).find('europe-docker.pkg.dev');
    expect(credential?.password).toBe('gcloud-secret');
    expect(helpers.calls).toEqual(['gcloud europe-docker.pkg.dev']);
  });

  it('uses the Docker Hub key for docker.io and the default store as a fallback', async () => {
    await writeFile(configPath, JSON.stringify({ credsStore: 'desktop' }));
    const helpers = new StubHelperRunner();
    await new DockerConfigCredentialProvider(configPath, helpers).find(
      'docker.io'
    );
    expect(helpers.calls[0]).toBe('desktop https://index.docker.io/v1/');
  });

  it('returns nothing without a config file', async () => {
    expect(
      await new DockerConfigCredentialProvider(
        join(directory, 'missing.json')
      ).find('ghcr.io')
    ).toBeUndefined();
  });
});

describe('ChainCredentialProvider', () => {
  it('returns the first credential found', async () => {
    const chain = new ChainCredentialProvider([
      new EnvironmentCredentialProvider({}),
      new EnvironmentCredentialProvider({
        OKFPM_REGISTRY_HOST: 'ghcr.io',
        OKFPM_REGISTRY_PASSWORD: 'p',
      }),
    ]);
    expect(await chain.find('ghcr.io')).toEqual({
      username: 'okfpm',
      password: 'p',
    });
  });
});
