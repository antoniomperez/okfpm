/**
 * The machine-readable output of the commands that accept `--json`.
 *
 * It is a public contract that scripts, CI pipelines and agent integrations rely on: every
 * document carries the {@link JsonReport.SCHEMA_VERSION} it follows. Fields may be added within
 * a schema version; renaming or removing one requires a new schema version.
 */
export class JsonReport {
  /**
   * Version of the schema of the JSON documents.
   */
  public static readonly SCHEMA_VERSION = 1;

  /**
   * Builds a JSON document with the schema version first.
   *
   * @param body the fields of the document
   */
  public static document<TBody extends object>(
    body: TBody
  ): { schemaVersion: number } & TBody {
    return { schemaVersion: JsonReport.SCHEMA_VERSION, ...body };
  }
}
