import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ReleaseNotesPage } from './release-notes-page.js';
import { GitTagReleaseSource } from './release-source.js';

const [repository, output] = process.argv.slice(2);
const page = await new ReleaseNotesPage(
  new GitTagReleaseSource(process.cwd()),
  repository
).render();
await mkdir(dirname(output), { recursive: true });
await writeFile(output, page);
