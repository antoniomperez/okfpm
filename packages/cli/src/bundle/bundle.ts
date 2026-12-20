import { posix } from 'node:path';
import { TarEntry } from '../archive/tar-entry.js';

/**
 * The files of an OKF bundle, held in memory with paths relative to the bundle root.
 */
export class Bundle {
  /**
   * Name of the bundle index file.
   */
  public static readonly INDEX_FILE = 'index.md';

  /**
   * Name of the bundle change log file.
   */
  public static readonly LOG_FILE = 'log.md';

  private readonly files: ReadonlyMap<string, Buffer>;

  /**
   * @param files the files of the bundle, keyed by relative POSIX path
   */
  public constructor(files: Iterable<TarEntry>) {
    const map = new Map<string, Buffer>();
    for (const file of files) {
      map.set(file.path, file.content);
    }
    this.files = map;
  }

  /**
   * Relative paths of every file, sorted.
   */
  public get paths(): string[] {
    return [...this.files.keys()].sort();
  }

  /**
   * Every file of the bundle, sorted by path.
   */
  public get entries(): TarEntry[] {
    return this.paths.map((path) => ({ path, content: this.files.get(path)! }));
  }

  /**
   * Number of files in the bundle.
   */
  public get size(): number {
    return this.files.size;
  }

  /**
   * Whether the bundle has a file at a path.
   *
   * @param path relative POSIX path
   */
  public has(path: string): boolean {
    return this.files.has(path);
  }

  /**
   * Returns the content of a file as UTF-8 text.
   *
   * @param path relative POSIX path
   */
  public text(path: string): string | undefined {
    return this.files.get(path)?.toString('utf8');
  }

  /**
   * Relative paths of every Markdown file, sorted.
   */
  public get markdownPaths(): string[] {
    return this.paths.filter(
      (path) => posix.extname(path).toLowerCase() === '.md'
    );
  }
}
