import { TarEntry } from './tar-entry.js';
import { OkfpmError } from '../errors/okfpm-error.js';

/**
 * Reads POSIX tar archives that hold regular files.
 *
 * Directory entries and global PAX headers are ignored. Links, devices and other
 * special entries are rejected, because a bundle only holds regular files.
 */
export class TarReader {
  private static readonly BLOCK_SIZE = 512;

  /**
   * Reads every regular file of an archive.
   *
   * @param archive the uncompressed tar archive
   */
  public read(archive: Buffer): TarEntry[] {
    const entries: TarEntry[] = [];
    let offset = 0;
    let paxPath: string | undefined;
    while (offset + TarReader.BLOCK_SIZE <= archive.length) {
      const header = archive.subarray(offset, offset + TarReader.BLOCK_SIZE);
      if (header.every((byte) => byte === 0)) {
        break;
      }
      this.verifyChecksum(header);
      const size = this.readOctal(header, 124, 12);
      const type = String.fromCharCode(header[156] || 0x30);
      const dataStart = offset + TarReader.BLOCK_SIZE;
      const dataEnd = dataStart + size;
      if (dataEnd > archive.length) {
        throw new OkfpmError('The archive is truncated.');
      }
      const data = archive.subarray(dataStart, dataEnd);
      offset =
        dataStart +
        Math.ceil(size / TarReader.BLOCK_SIZE) * TarReader.BLOCK_SIZE;

      if (type === 'x') {
        paxPath = this.readPaxPath(data) ?? paxPath;
        continue;
      }
      if (type === 'g' || type === '5') {
        paxPath = undefined;
        continue;
      }
      if (type !== '0' && type !== '7') {
        throw new OkfpmError(
          `The archive contains an unsupported entry of type "${type}": bundles only hold regular files.`
        );
      }
      const path = paxPath ?? this.readPath(header);
      paxPath = undefined;
      entries.push({ path, content: Buffer.from(data) });
    }
    return entries;
  }

  private verifyChecksum(header: Buffer): void {
    const expected = this.readOctal(header, 148, 8);
    let actual = 0;
    for (let index = 0; index < header.length; index++) {
      actual += index >= 148 && index < 156 ? 0x20 : header[index];
    }
    if (actual !== expected) {
      throw new OkfpmError(
        'The archive is corrupt: a header checksum does not match.'
      );
    }
  }

  private readPath(header: Buffer): string {
    const name = this.readString(header, 0, 100);
    const magic = this.readString(header, 257, 6);
    const prefix = magic.startsWith('ustar')
      ? this.readString(header, 345, 155)
      : '';
    return prefix ? `${prefix}/${name}` : name;
  }

  private readPaxPath(data: Buffer): string | undefined {
    let offset = 0;
    let path: string | undefined;
    while (offset < data.length) {
      const space = data.indexOf(0x20, offset);
      if (space === -1) {
        break;
      }
      const length = Number.parseInt(
        data.subarray(offset, space).toString('latin1'),
        10
      );
      if (!Number.isFinite(length) || length <= 0) {
        throw new OkfpmError('The archive contains a malformed PAX header.');
      }
      const record = data
        .subarray(space + 1, offset + length - 1)
        .toString('utf8');
      const separator = record.indexOf('=');
      if (separator !== -1 && record.slice(0, separator) === 'path') {
        path = record.slice(separator + 1);
      }
      offset += length;
    }
    return path;
  }

  private readString(header: Buffer, offset: number, length: number): string {
    const field = header.subarray(offset, offset + length);
    const end = field.indexOf(0);
    return field.subarray(0, end === -1 ? field.length : end).toString('utf8');
  }

  private readOctal(header: Buffer, offset: number, length: number): number {
    const text = this.readString(header, offset, length).trim();
    return text === '' ? 0 : Number.parseInt(text, 8);
  }
}
