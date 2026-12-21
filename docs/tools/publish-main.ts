import { readFile } from 'node:fs/promises';
import { AstroSiteBuilder } from './site-builder.js';
import { VersionedSite } from './versioned-site.js';

const [versionFile, basePath] = process.argv.slice(2);
const pages = process.env.OKFPM_PAGES_DIRECTORY;
if (!pages) {
  throw new Error(
    'Set OKFPM_PAGES_DIRECTORY to the checkout of the pages branch.'
  );
}
const { version } = JSON.parse(await readFile(versionFile, 'utf8')) as {
  version: string;
};
const publication = await new VersionedSite(
  pages,
  basePath,
  new AstroSiteBuilder(process.cwd())
).publish(version);
console.log(
  `Published the documentation of ${version} in ${publication.version}/${publication.latest ? ' and latest/' : ''}.`
);
