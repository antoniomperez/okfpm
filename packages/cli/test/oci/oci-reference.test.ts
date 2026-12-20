import { describe, expect, it } from 'vitest';
import { Digest } from '../../src/oci/digest.js';
import { OciReference } from '../../src/oci/oci-reference.js';

describe('OciReference', () => {
  const digest = Digest.of('manifest');

  it.each([
    ['ghcr.io/acme/runbooks:1.2.0', 'ghcr.io', 'acme/runbooks', '1.2.0'],
    ['localhost:5000/runbooks:latest', 'localhost:5000', 'runbooks', 'latest'],
    [
      'europe-docker.pkg.dev/p/r/runbooks:2',
      'europe-docker.pkg.dev',
      'p/r/runbooks',
      '2',
    ],
    ['acme/runbooks:1', 'docker.io', 'acme/runbooks', '1'],
    ['runbooks', 'docker.io', 'library/runbooks', undefined],
  ])('parses %s', (value, registry, repository, tag) => {
    const reference = OciReference.parse(value);
    expect([reference.registry, reference.repository, reference.tag]).toEqual([
      registry,
      repository,
      tag,
    ]);
  });

  it('parses a digest and prefers it as the manifest reference', () => {
    const reference = OciReference.parse(
      `ghcr.io/acme/runbooks:1.0.0@${digest.toString()}`
    );
    expect(reference.digest?.equals(digest)).toBe(true);
    expect(reference.manifestReference).toBe(digest.toString());
    expect(reference.toString()).toBe(
      `ghcr.io/acme/runbooks:1.0.0@${digest.toString()}`
    );
  });

  it('maps Docker Hub to its API host and detects local registries', () => {
    expect(OciReference.parse('acme/runbooks:1').apiHost).toBe(
      'registry-1.docker.io'
    );
    expect(OciReference.parse('localhost:5000/a:1').isLocal).toBe(true);
    expect(OciReference.parse('ghcr.io/a:1').isLocal).toBe(false);
  });

  it('rejects invalid names and tags', () => {
    expect(() => OciReference.parse('ghcr.io/Acme/Runbooks:1')).toThrow(
      /repository name/
    );
    expect(() => OciReference.parse('ghcr.io/acme/runbooks:-bad')).toThrow(
      /tag/
    );
  });

  it('requires a tag or digest to address a manifest', () => {
    expect(
      () => OciReference.parse('ghcr.io/acme/runbooks').manifestReference
    ).toThrow(/neither a tag nor a digest/);
  });
});

describe('Digest', () => {
  it('computes and parses SHA-256 digests', () => {
    const digest = Digest.of('abc');
    expect(digest.toString()).toBe(
      'sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(Digest.parse(digest.toString()).equals(digest)).toBe(true);
    expect(digest.matches(Buffer.from('abc'))).toBe(true);
    expect(() => Digest.parse('md5:abc')).toThrow(/not a valid digest/);
  });
});
