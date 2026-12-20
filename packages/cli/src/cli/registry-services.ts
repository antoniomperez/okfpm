import { CredentialProvider } from '../oci/credentials.js';
import {
  FetchFunction,
  RegistryAuthenticator,
} from '../oci/registry-authenticator.js';
import { RegistryClient } from '../oci/registry-client.js';
import { BundleFetcher } from '../publishing/bundle-fetcher.js';
import { BundlePublisher } from '../publishing/bundle-publisher.js';

/**
 * Connection options chosen on the command line.
 */
export interface ConnectionOptions {
  /**
   * Use plain HTTP instead of HTTPS.
   */
  readonly plainHttp?: boolean;
}

/**
 * Creates the registry-backed services with the connection options of each command.
 */
export class RegistryServices {
  /**
   * @param credentials finds registry credentials
   * @param fetchFunction performs HTTP requests
   */
  public constructor(
    private readonly credentials: CredentialProvider,
    private readonly fetchFunction: FetchFunction = fetch
  ) {}

  /**
   * Creates a registry client.
   *
   * @param options the connection options
   */
  public client(options: ConnectionOptions = {}): RegistryClient {
    return new RegistryClient(
      new RegistryAuthenticator(this.credentials, this.fetchFunction),
      this.fetchFunction,
      {
        plainHttp: options.plainHttp,
      }
    );
  }

  /**
   * Creates a bundle publisher.
   *
   * @param options the connection options
   */
  public publisher(options: ConnectionOptions = {}): BundlePublisher {
    return new BundlePublisher(this.client(options));
  }

  /**
   * Creates a bundle fetcher.
   *
   * @param options the connection options
   */
  public fetcher(options: ConnectionOptions = {}): BundleFetcher {
    return new BundleFetcher(this.client(options));
  }
}
