import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { BlobCache } from './blob-cache.js';
import { BundleRequirement } from './bundle-requirement.js';
import { ContentChanges, ContentDigest } from './content-digest.js';
import { OkfLayout } from './okf-layout.js';
import { AuthoredBundle, ProjectFiles } from './project-files.js';
import { LockedBundle, ProjectLock } from './project-lock.js';
import { ProjectManifest } from './project-manifest.js';
import { VersionResolver } from './version-resolver.js';
import { BundleArchive } from '../bundle/bundle-archive.js';
import { BundleMetadata } from '../bundle/bundle-metadata.js';
import { BundleReader } from '../bundle/bundle-reader.js';
import { BundleWriter } from '../bundle/bundle-writer.js';
import { Bundle } from '../bundle/bundle.js';
import { OkfpmError } from '../errors/okfpm-error.js';
import { Digest } from '../oci/digest.js';
import { OciReference } from '../oci/oci-reference.js';
import { RegistryClient } from '../oci/registry-client.js';
import { BundleFetcher } from '../publishing/bundle-fetcher.js';

/**
 * Options of {@link ProjectInstaller.install}.
 */
export interface InstallOptions {
  /**
   * Install exactly what the lock file pins and fail when it does not match the manifest.
   */
  readonly frozenLockfile?: boolean;

  /**
   * Replace installed bundles that were modified locally.
   */
  readonly force?: boolean;
}

/**
 * What an install changed.
 */
export interface InstallReport {
  /**
   * Bundles downloaded and written, as `name@tag`.
   */
  readonly installed: readonly string[];

  /**
   * Bundles that were already installed and intact, as `name@tag`.
   */
  readonly unchanged: readonly string[];

  /**
   * Bundles removed because the manifest no longer lists them.
   */
  readonly removed: readonly string[];
}

/**
 * A problem found by {@link ProjectInstaller.verify}.
 */
export interface VerificationProblem {
  /**
   * The bundle with the problem.
   */
  readonly name: string;

  /**
   * What is wrong.
   */
  readonly message: string;

  /**
   * The files that differ from the installed bundle, when the original archive is in the cache.
   */
  readonly changes?: ContentChanges;
}

/**
 * A bundle of the manifest compared with the versions its repository offers, as reported by
 * {@link ProjectInstaller.outdated}.
 */
export interface OutdatedBundle {
  /**
   * The bundle name.
   */
  readonly name: string;

  /**
   * The requirement, as written in `okfpm.yaml`.
   */
  readonly requirement: string;

  /**
   * The tag the lock file pins, `undefined` when the bundle is not locked yet.
   */
  readonly current?: string;

  /**
   * The tag the requirement resolves to now, which `okfpm update` would install.
   */
  readonly wanted: string;

  /**
   * The highest semver tag of the repository, which may be outside the requirement.
   */
  readonly latest?: string;

  /**
   * Whether `okfpm update` would install another artifact: a newer tag, or the same tag moved to
   * another digest.
   */
  readonly updateAvailable: boolean;
}

/**
 * The state of an installed bundle compared with its expected content.
 */
type InstalledState = 'missing' | 'intact' | 'modified';

/**
 * A bundle of the manifest as the project has it, as reported by {@link ProjectInstaller.list}.
 */
export interface ListedBundle {
  /**
   * The bundle name, which is its directory under `.okf/`.
   */
  readonly name: string;

  /**
   * The requirement, as written in `okfpm.yaml`.
   */
  readonly requirement: string;

  /**
   * Whether the bundle is installed and unmodified, `not-locked` when `okfpm install` has not
   * resolved its requirement yet.
   */
  readonly state: InstalledState | 'not-locked';

  /**
   * The locked reference, pinned to its manifest digest.
   */
  readonly reference?: string;

  /**
   * The locked tag.
   */
  readonly tag?: string;

  /**
   * The locked manifest digest.
   */
  readonly digest?: string;

  /**
   * The bundle title, from its `index.md`.
   */
  readonly title?: string;

  /**
   * The bundle description, from its `index.md`.
   */
  readonly description?: string;
}

/**
 * An artifact chosen for a requirement.
 */
interface ResolvedBundle {
  /**
   * The reference, with its tag and manifest digest.
   */
  readonly reference: OciReference;

  /**
   * The digest of the bundle layer.
   */
  readonly archive: Digest;
}

/**
 * Installs the bundles a consumer project depends on and checks that they stay unmodified.
 */
export class ProjectInstaller {
  /**
   * @param layout where the project keeps its okfpm files
   * @param registry lists the tags of bundle repositories
   * @param fetcher downloads bundle manifests
   * @param cache caches downloaded archives
   * @param files writes the generated project files
   * @param archive unpacks bundle archives
   * @param reader reads installed bundles from disk
   * @param writer writes bundles to disk
   * @param resolver picks the tag of each requirement
   * @param contentDigest computes and compares bundle contents
   */
  public constructor(
    private readonly layout: OkfLayout,
    private readonly registry: RegistryClient,
    private readonly fetcher: BundleFetcher,
    private readonly cache: BlobCache,
    private readonly files: ProjectFiles = new ProjectFiles(),
    private readonly archive: BundleArchive = new BundleArchive(),
    private readonly reader: BundleReader = new BundleReader(),
    private readonly writer: BundleWriter = new BundleWriter(),
    private readonly resolver: VersionResolver = new VersionResolver(),
    private readonly contentDigest: ContentDigest = new ContentDigest()
  ) {}

  /**
   * Prepares a project: creates `.okf/` with an empty manifest and lock, the index, the agent
   * instructions and `.okf/.gitignore`. Existing manifest and lock files are kept, so it also
   * declares more bundles the project writes in a project already initialized.
   *
   * @param agentsFiles the agent instruction files to maintain, detected when omitted
   * @param authored directories of bundles the project writes itself; a minimal root `index.md`
   *   is created in each one that has none
   */
  public async init(
    agentsFiles?: readonly string[],
    authored: readonly string[] = []
  ): Promise<ProjectManifest> {
    await mkdir(this.layout.directory, { recursive: true });
    const existing = await ProjectManifest.load(this.layout.manifestPath).catch(
      () => undefined
    );
    const manifest = existing ?? new ProjectManifest();
    if (agentsFiles && agentsFiles.length > 0) {
      manifest.agentsFiles = [...agentsFiles];
    } else if (manifest.agentsFiles.length === 0) {
      manifest.agentsFiles = await this.files.detectAgentsFiles(this.layout);
    }
    for (const directory of authored) {
      manifest.addAuthored(directory);
      await this.scaffold(ProjectManifest.authoredDirectory(directory));
    }
    await manifest.save(this.layout.manifestPath);
    const lock = await ProjectLock.load(this.layout.lockPath);
    await lock.save(this.layout.lockPath);
    await this.writeProjectFiles(manifest, lock);
    return manifest;
  }

  /**
   * Adds a bundle to the manifest and installs it.
   *
   * @param specification the requirement, such as `ghcr.io/acme/runbooks:^1.2`
   * @param name the local name, by default the last segment of the repository
   */
  public async add(
    specification: string,
    name?: string
  ): Promise<InstallReport> {
    const manifest = await this.loadOrInitManifest();
    const requirement = BundleRequirement.parse(
      name ?? BundleRequirement.defaultName(specification),
      specification
    );
    manifest.set(requirement);
    const report = await this.synchronize(
      manifest,
      await ProjectLock.load(this.layout.lockPath),
      {},
      new Set([requirement.name])
    );
    await manifest.save(this.layout.manifestPath);
    return report;
  }

  /**
   * Removes a bundle from the manifest and from disk.
   *
   * @param name the bundle name
   */
  public async remove(name: string): Promise<InstallReport> {
    const manifest = await ProjectManifest.load(this.layout.manifestPath);
    if (!manifest.remove(name)) {
      throw new OkfpmError(`"${name}" is not in ${OkfLayout.MANIFEST}.`);
    }
    const report = await this.synchronize(
      manifest,
      await ProjectLock.load(this.layout.lockPath),
      {},
      new Set()
    );
    await manifest.save(this.layout.manifestPath);
    return report;
  }

  /**
   * Installs every bundle of the manifest.
   *
   * @param options the install options
   */
  public async install(options: InstallOptions = {}): Promise<InstallReport> {
    const manifest = await ProjectManifest.load(this.layout.manifestPath);
    const lock = await ProjectLock.load(this.layout.lockPath);
    if (options.frozenLockfile) {
      this.ensureLockMatches(manifest, lock);
    }
    return this.synchronize(manifest, lock, options, new Set());
  }

  /**
   * Resolves the requirements again and installs the newest versions they allow.
   *
   * @param names the bundles to update, every bundle when empty
   * @param options the install options
   */
  public async update(
    names: readonly string[] = [],
    options: InstallOptions = {}
  ): Promise<InstallReport> {
    const manifest = await ProjectManifest.load(this.layout.manifestPath);
    for (const name of names) {
      if (!manifest.get(name)) {
        throw new OkfpmError(`"${name}" is not in ${OkfLayout.MANIFEST}.`);
      }
    }
    const targets = new Set(
      names.length > 0
        ? names
        : manifest.bundles.map((requirement) => requirement.name)
    );
    return this.synchronize(
      manifest,
      await ProjectLock.load(this.layout.lockPath),
      options,
      targets
    );
  }

  /**
   * Lists the bundles of the manifest with what the lock pins and whether they are intact, without
   * reaching the registry.
   *
   * @returns one entry per bundle of the manifest, in manifest order
   */
  public async list(): Promise<ListedBundle[]> {
    const manifest = await ProjectManifest.load(this.layout.manifestPath);
    const lock = await ProjectLock.load(this.layout.lockPath);
    const bundles: ListedBundle[] = [];
    for (const requirement of manifest.bundles) {
      const entry = lock.get(requirement.name);
      if (!entry || entry.requirement !== requirement.specification) {
        bundles.push({
          name: requirement.name,
          requirement: requirement.specification,
          state: 'not-locked',
        });
        continue;
      }
      bundles.push({
        name: entry.name,
        requirement: entry.requirement,
        state: await this.installedState(entry.name, entry.content),
        reference: entry.reference.toString(),
        tag: entry.reference.tag,
        digest: entry.reference.digest?.toString(),
        title: entry.title,
        description: entry.description,
      });
    }
    return bundles;
  }

  /**
   * Compares every bundle of the manifest with the tags of its repository, without changing the
   * project.
   *
   * @returns one entry per bundle of the manifest, in manifest order
   */
  public async outdated(): Promise<OutdatedBundle[]> {
    const manifest = await ProjectManifest.load(this.layout.manifestPath);
    const lock = await ProjectLock.load(this.layout.lockPath);
    const report: OutdatedBundle[] = [];
    for (const requirement of manifest.bundles) {
      const tags = await this.registry.listTags(requirement.repository);
      const wanted = this.resolver.resolve(requirement, tags);
      const entry = lock.get(requirement.name);
      const locked =
        entry?.requirement === requirement.specification ? entry : undefined;
      report.push({
        name: requirement.name,
        requirement: requirement.specification,
        current: locked?.reference.tag,
        wanted,
        latest: this.resolver.latest(tags),
        updateAvailable:
          locked?.reference.tag !== wanted ||
          !(
            await this.fetcher.inspect(requirement.repository.withTag(wanted))
          ).digest.equals(locked.reference.digest!),
      });
    }
    return report;
  }

  /**
   * Checks that every locked bundle is installed and unmodified.
   *
   * @returns the problems found, none when the project is intact
   */
  public async verify(): Promise<VerificationProblem[]> {
    const manifest = await ProjectManifest.load(this.layout.manifestPath);
    const lock = await ProjectLock.load(this.layout.lockPath);
    const problems: VerificationProblem[] = [];
    for (const requirement of manifest.bundles) {
      const entry = lock.get(requirement.name);
      if (!entry || entry.requirement !== requirement.specification) {
        problems.push({
          name: requirement.name,
          message: `is not locked: run "okfpm install"`,
        });
      }
    }
    for (const entry of lock.bundles) {
      const state = await this.installedState(entry.name, entry.content);
      if (state === 'missing') {
        problems.push({
          name: entry.name,
          message: 'is not installed: run "okfpm install"',
        });
      } else if (state === 'modified') {
        problems.push({
          name: entry.name,
          message: `was modified locally: its source of truth is ${entry.reference.name}`,
          changes: await this.changes(entry),
        });
      }
    }
    return problems;
  }

  private async loadOrInitManifest(): Promise<ProjectManifest> {
    return ProjectManifest.load(this.layout.manifestPath).catch(() =>
      this.init()
    );
  }

  private ensureLockMatches(
    manifest: ProjectManifest,
    lock: ProjectLock
  ): void {
    const required = new Set(
      manifest.bundles.map((requirement) => requirement.name)
    );
    const outdated =
      manifest.bundles.some(
        (requirement) =>
          lock.get(requirement.name)?.requirement !== requirement.specification
      ) || lock.bundles.some((entry) => !required.has(entry.name));
    if (outdated) {
      throw new OkfpmError(
        `${OkfLayout.LOCK} does not match ${OkfLayout.MANIFEST}: run "okfpm install" and commit the lock file.`
      );
    }
  }

  private async synchronize(
    manifest: ProjectManifest,
    lock: ProjectLock,
    options: InstallOptions,
    refresh: ReadonlySet<string>
  ): Promise<InstallReport> {
    await mkdir(this.layout.directory, { recursive: true });
    const entries: LockedBundle[] = [];
    const installed: string[] = [];
    const unchanged: string[] = [];
    for (const requirement of manifest.bundles) {
      const previous = lock.get(requirement.name);
      const reusable =
        previous &&
        previous.requirement === requirement.specification &&
        !refresh.has(requirement.name)
          ? previous
          : undefined;
      const resolved: ResolvedBundle =
        reusable ?? (await this.resolve(requirement));
      const reference = resolved.reference;
      const state = await this.installedState(
        requirement.name,
        previous?.content
      );
      if (state === 'modified' && !options.force) {
        throw new OkfpmError(
          `${OkfLayout.DIRECTORY}/${requirement.name} was modified locally: its source of truth is ${requirement.repository.name}. Run "okfpm install --force" to discard the local changes.`
        );
      }
      if (
        state === 'intact' &&
        previous &&
        reference.digest!.equals(previous.reference.digest!)
      ) {
        entries.push(
          new LockedBundle(
            requirement.name,
            requirement.specification,
            reference,
            resolved.archive,
            previous.content,
            previous.title,
            previous.description
          )
        );
        unchanged.push(
          `${requirement.name}@${reference.tag ?? reference.digest!.toString()}`
        );
        continue;
      }
      const bundle = await this.download(resolved);
      const content = this.contentDigest.of(bundle);
      if (reusable && !content.equals(reusable.content)) {
        throw new OkfpmError(
          `The content of ${reference.toString()} does not match ${OkfLayout.LOCK}.`
        );
      }
      await this.writer.write(
        bundle,
        this.layout.bundleDirectory(requirement.name),
        { force: true, readOnly: true }
      );
      const metadata = BundleMetadata.of(bundle);
      entries.push(
        new LockedBundle(
          requirement.name,
          requirement.specification,
          reference,
          resolved.archive,
          content,
          metadata.title,
          metadata.description
        )
      );
      installed.push(
        `${requirement.name}@${reference.tag ?? reference.digest!.toString()}`
      );
    }
    const required = new Set(
      manifest.bundles.map((requirement) => requirement.name)
    );
    const removed: string[] = [];
    for (const entry of lock.bundles.filter(
      (candidate) => !required.has(candidate.name)
    )) {
      await rm(this.layout.bundleDirectory(entry.name), {
        recursive: true,
        force: true,
      });
      removed.push(entry.name);
    }
    const nextLock = new ProjectLock(entries);
    await nextLock.save(this.layout.lockPath);
    await this.writeProjectFiles(manifest, nextLock);
    return { installed, unchanged, removed };
  }

  private async resolve(
    requirement: BundleRequirement
  ): Promise<ResolvedBundle> {
    const tag = this.resolver.resolve(
      requirement,
      await this.registry.listTags(requirement.repository)
    );
    const reference = requirement.repository.withTag(tag);
    const manifest = await this.fetcher.inspect(reference);
    return {
      reference: reference.withDigest(manifest.digest),
      archive: Digest.parse(manifest.bundleLayer.digest),
    };
  }

  private async download(resolved: ResolvedBundle): Promise<Bundle> {
    const cached = await this.cache.get(resolved.archive);
    if (cached) {
      return this.archive.unpack(cached);
    }
    const archive = await this.registry.pullBlob(
      resolved.reference,
      resolved.archive
    );
    await this.cache.put(archive);
    return this.archive.unpack(archive);
  }

  private async installedState(
    name: string,
    expected: Digest | undefined
  ): Promise<InstalledState> {
    const directory = this.layout.bundleDirectory(name);
    const exists = await stat(directory).then(
      (info) => info.isDirectory(),
      () => false
    );
    if (!exists) {
      return 'missing';
    }
    if (!expected) {
      return 'modified';
    }
    return this.contentDigest
      .of(await this.reader.read(directory))
      .equals(expected)
      ? 'intact'
      : 'modified';
  }

  private async changes(
    entry: LockedBundle
  ): Promise<ContentChanges | undefined> {
    const cached = await this.cache.get(entry.archive);
    if (!cached) {
      return undefined;
    }
    return this.contentDigest.compare(
      this.archive.unpack(cached),
      await this.reader.read(this.layout.bundleDirectory(entry.name))
    );
  }

  /**
   * Describes the bundles the project writes itself, from the root `index.md` of each one.
   *
   * @returns one entry per directory of `authored`, sorted
   */
  public async authored(): Promise<AuthoredBundle[]> {
    const manifest = await ProjectManifest.load(this.layout.manifestPath);
    return this.describeAuthored(manifest);
  }

  private async describeAuthored(
    manifest: ProjectManifest
  ): Promise<AuthoredBundle[]> {
    const bundles: AuthoredBundle[] = [];
    for (const directory of manifest.authored) {
      const metadata = await this.reader
        .read(this.layout.resolve(directory))
        .then(
          (bundle) => BundleMetadata.of(bundle),
          () => undefined
        );
      bundles.push({
        directory,
        title: metadata?.title,
        description: metadata?.description,
      });
    }
    return bundles;
  }

  private async scaffold(directory: string): Promise<void> {
    const root = this.layout.resolve(directory);
    const index = join(root, Bundle.INDEX_FILE);
    const exists = await stat(index).then(
      () => true,
      () => false
    );
    if (exists) {
      return;
    }
    const name = basename(directory);
    const title = name.charAt(0).toUpperCase() + name.slice(1);
    await mkdir(root, { recursive: true });
    await writeFile(
      index,
      [
        '---',
        'okf_version: "0.3"',
        `title: ${JSON.stringify(title)}`,
        `description: ${JSON.stringify(`OKF knowledge written in ${directory}/.`)}`,
        '---',
        `# ${title}`,
        '',
      ].join('\n')
    );
  }

  private async writeProjectFiles(
    manifest: ProjectManifest,
    lock: ProjectLock
  ): Promise<void> {
    await this.files.writeIndex(
      this.layout,
      lock.bundles,
      await this.describeAuthored(manifest)
    );
    await this.files.writeAgentInstructions(this.layout, manifest.agentsFiles, {
      consumes: manifest.bundles.length > 0,
      authored: manifest.authored,
    });
    await this.files.writeGitignore(this.layout);
  }
}
