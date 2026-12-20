import { describe, expect, it } from 'vitest';
import { DeterministicGzip } from '../../src/archive/deterministic-gzip.js';
import { TarReader } from '../../src/archive/tar-reader.js';
import { TarWriter } from '../../src/archive/tar-writer.js';

describe('TarWriter and TarReader', () => {
  const writer = new TarWriter();
  const reader = new TarReader();

  it('round-trips files sorted by path', () => {
    const archive = writer.write([
      { path: 'b.md', content: Buffer.from('second') },
      { path: 'a/c.md', content: Buffer.from('first') },
    ]);
    expect(reader.read(archive)).toEqual([
      { path: 'a/c.md', content: Buffer.from('first') },
      { path: 'b.md', content: Buffer.from('second') },
    ]);
  });

  it('writes the same bytes whatever the input order', () => {
    const first = writer.write([
      { path: 'x.md', content: Buffer.from('x') },
      { path: 'y.md', content: Buffer.from('y') },
    ]);
    const second = writer.write([
      { path: 'y.md', content: Buffer.from('y') },
      { path: 'x.md', content: Buffer.from('x') },
    ]);
    expect(first.equals(second)).toBe(true);
  });

  it('stores paths longer than a ustar name with a prefix', () => {
    const path = `${'d'.repeat(120)}/${'f'.repeat(90)}.md`;
    expect(
      reader.read(writer.write([{ path, content: Buffer.from('long') }]))[0]
        .path
    ).toBe(path);
  });

  it('stores paths that do not fit a ustar header in a PAX header', () => {
    const path = `${'n'.repeat(300)}.md`;
    const unicode = 'conceptos/señales-ñandú.md';
    const entries = reader.read(
      writer.write([
        { path, content: Buffer.from('pax') },
        { path: unicode, content: Buffer.from('utf8') },
      ])
    );
    expect(entries.map((entry) => entry.path)).toEqual([unicode, path]);
  });

  it('rejects an archive with a corrupt header', () => {
    const archive = writer.write([{ path: 'a.md', content: Buffer.from('a') }]);
    archive[0] = 'z'.charCodeAt(0);
    expect(() => reader.read(archive)).toThrow(/checksum/);
  });

  it('rejects links', () => {
    const archive = writer.write([{ path: 'a.md', content: Buffer.from('') }]);
    archive[156] = '2'.charCodeAt(0);
    let checksum = 0;
    archive.fill(' ', 148, 156);
    for (let index = 0; index < 512; index++) {
      checksum += archive[index];
    }
    archive.write(checksum.toString(8).padStart(6, '0'), 148, 6, 'latin1');
    archive[154] = 0;
    expect(() => reader.read(archive)).toThrow(/unsupported entry/);
  });
});

describe('DeterministicGzip', () => {
  const gzip = new DeterministicGzip();

  it('produces the same bytes for the same input with no timestamp and an unknown OS', () => {
    const data = Buffer.from('knowledge '.repeat(100));
    const first = gzip.compress(data);
    expect(first.equals(gzip.compress(data))).toBe(true);
    expect(first.readUInt32LE(4)).toBe(0);
    expect(first[9]).toBe(0xff);
    expect(gzip.decompress(first).equals(data)).toBe(true);
  });

  it('reports data that is not gzip', () => {
    expect(() => gzip.decompress(Buffer.from('plain'))).toThrow(
      /could not be decompressed/
    );
  });
});
