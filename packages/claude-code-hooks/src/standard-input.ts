/**
 * Reads everything a process receives on a readable stream.
 */
export class StandardInput {
  /**
   * @param stream the stream to read, usually `process.stdin`
   */
  public constructor(private readonly stream: NodeJS.ReadableStream) {}

  /**
   * Reads the stream until it ends.
   *
   * @returns the text received, decoded as UTF-8
   */
  public async read(): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of this.stream) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
  }
}
