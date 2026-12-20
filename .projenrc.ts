import { OkfpmCliProject, OkfpmRootProject, ReleaseVersion } from './projenrc';

const repository = 'https://github.com/antoniomperez/okfpm';
const version = ReleaseVersion.fromFile();

const root = new OkfpmRootProject({ repository });
new OkfpmCliProject({ parent: root, version, repository });

root.synth();
