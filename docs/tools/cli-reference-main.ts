import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CliReference } from './cli-reference.js';
import { ExecutableHelpSource } from './help-source.js';

const [executable, output] = process.argv.slice(2);
const page = await new CliReference(
  new ExecutableHelpSource(executable),
  'okfpm'
).render();
await mkdir(dirname(output), { recursive: true });
await writeFile(output, page);
