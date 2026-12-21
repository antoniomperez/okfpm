import { SiteLinkChecker } from './site-link-checker.js';

const [directory, base] = process.argv.slice(2);
const broken = await new SiteLinkChecker(directory, base).check();
for (const link of broken) {
  console.error(
    `error: ${link.page} links to ${link.href}, which is not part of the site`
  );
}
if (broken.length > 0) {
  process.exitCode = 1;
} else {
  console.log(`Every internal link of ${directory} resolves.`);
}
