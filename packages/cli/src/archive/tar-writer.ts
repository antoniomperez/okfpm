import { TarEntry } from './tar-entry.js';

/**
 * Writes deterministic POSIX tar archives that hold regular files only.
 *
 * Entries are sorted by path and every header has a fixed mode, owner and modification time,
 * so the same files always produce the same bytes. Paths that do not fit a ustar header
 * are stored with a PAX extended header.
 */
export class TarWriter {
  private static readonly BLOCK_SIZE = 512;
  private static readonly FILE_MODE = 0o644;
  private static readonly NAME_LENGTH = 100;
  private static readonly PREFIX_LENGTH = 155;

  /**
   * Writes an archive with the given files.
   *
   * @param entries the files to store, in any order
   */
  public write(entries: readonly TarEntry[]): Buffer {
    const sorted = [...entries].sort((left, right) =>
      left.path < right.path ? -1 : left.path > right.path ? 1 : 0
    );
    const blocks: Buffer[] = [];
    for (const entry of sorted) {
      blocks.push(...this.writeEntry(entry));
    }
    blocks.push(Buffer.alloc(TarWriter.BLOCK_SIZE * 2));
    return Buffer.concat(blocks);
  }

  private writeEntry(entry: TarEntry): Buffer[] {
    const blocks: Buffer[] = [];
    const split = this.splitPath(entry.path);
    if (split) {
      blocks.push(
        this.header(split.name, split.prefix, entry.content.length, '0')
      );
    } else {
      const pax = this.paxRecord('path', entry.path);
      blocks.push(
        this.header('././@PaxHeader', '', pax.length, 'x'),
        ...this.data(pax)
      );
      blocks.push(
        this.header(this.truncate(entry.path), '', entry.content.length, '0')
      );
    }
    blocks.push(...this.data(entry.content));
    return blocks;
  }

  private splitPath(
    path: string
  ): { name: string; prefix: string } | undefined {
    if (!this.isAscii(path)) {
      return undefined;
    }
    if (path.length <= TarWriter.NAME_LENGTH) {
      return { name: path, prefix: '' };
    }
    for (
      let index = path.indexOf('/');
      index !== -1;
      index = path.indexOf('/', index + 1)
    ) {
      const prefix = path.slice(0, index);
      const name = path.slice(index + 1);
      if (
        prefix.length <= TarWriter.PREFIX_LENGTH &&
        name.length <= TarWriter.NAME_LENGTH
      ) {
        return { name, prefix };
      }
    }
    return undefined;
  }

  private isAscii(value: string): boolean {
    return Buffer.byteLength(value, 'utf8') === value.length;
  }

  private truncate(path: string): string {
    return Buffer.from(path, 'utf8')
      .subarray(0, TarWriter.NAME_LENGTH)
      .toString('latin1');
  }

  private paxRecord(key: string, value: string): Buffer {
    const body = ` ${key}=${value}\n`;
    const bodyLength = Buffer.byteLength(body, 'utf8');
    let total = bodyLength + 1;
    while (String(total).length + bodyLength !== total) {
      total = String(total).length + bodyLength;
    }
    return Buffer.from(`${total}${body}`, 'utf8');
  }

  private header(
    name: string,
    prefix: string,
    size: number,
    type: string
  ): Buffer {
    const header = Buffer.alloc(TarWriter.BLOCK_SIZE);
    this.writeString(header, name, 0, TarWriter.NAME_LENGTH);
    this.writeOctal(header, TarWriter.FILE_MODE, 100, 8);
    this.writeOctal(header, 0, 108, 8);
    this.writeOctal(header, 0, 116, 8);
    this.writeOctal(header, size, 124, 12);
    this.writeOctal(header, 0, 136, 12);
    header.fill(' ', 148, 156);
    header.write(type, 156, 1, 'latin1');
    header.write('ustar\u000000', 257, 8, 'latin1');
    this.writeString(header, prefix, 345, TarWriter.PREFIX_LENGTH);
    let checksum = 0;
    for (const byte of header) {
      checksum += byte;
    }
    this.writeOctal(header, checksum, 148, 7);
    header[155] = 0x20;
    return header;
  }

  private writeString(
    header: Buffer,
    value: string,
    offset: number,
    length: number
  ): void {
    header.write(value, offset, length, 'latin1');
  }

  private writeOctal(
    header: Buffer,
    value: number,
    offset: number,
    length: number
  ): void {
    header.write(
      value.toString(8).padStart(length - 1, '0'),
      offset,
      length - 1,
      'latin1'
    );
    header[offset + length - 1] = 0;
  }

  private data(content: Buffer): Buffer[] {
    const padding =
      (TarWriter.BLOCK_SIZE - (content.length % TarWriter.BLOCK_SIZE)) %
      TarWriter.BLOCK_SIZE;
    return padding === 0 ? [content] : [content, Buffer.alloc(padding)];
  }
}
