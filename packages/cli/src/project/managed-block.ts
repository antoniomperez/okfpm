import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/**
 * A block of lines that okfpm owns inside a file the user also edits.
 *
 * The block sits between a begin and an end marker. Writing it replaces only what is between the
 * markers, or appends the block when the file has none, and never touches the rest of the file.
 */
export class ManagedBlock {
  /**
   * @param begin the line that opens the block
   * @param end the line that closes the block
   */
  public constructor(
    private readonly begin: string,
    private readonly end: string
  ) {}

  /**
   * Writes the block into a file, creating the file and its directory if needed.
   *
   * @param path the file
   * @param lines the content of the block, without markers
   * @returns whether the file changed
   */
  public async write(path: string, lines: readonly string[]): Promise<boolean> {
    const current = await readFile(path, 'utf8').catch(() => undefined);
    const next = this.apply(current ?? '', lines);
    if (next === current) {
      return false;
    }
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, next);
    return true;
  }

  /**
   * Returns a text with the block written into it.
   *
   * @param text the current text
   * @param lines the content of the block, without markers
   */
  public apply(text: string, lines: readonly string[]): string {
    const block = [this.begin, ...lines, this.end].join('\n');
    const start = text.indexOf(this.begin);
    const finish = start === -1 ? -1 : text.indexOf(this.end, start);
    if (start !== -1 && finish !== -1) {
      return `${text.slice(0, start)}${block}${text.slice(finish + this.end.length)}`;
    }
    if (text.trim() === '') {
      return `${block}\n`;
    }
    return `${text.replace(/\n*$/, '')}\n\n${block}\n`;
  }
}
