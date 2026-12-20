import { OkfpmRootProject } from './projenrc';

const repository = 'https://github.com/antoniomperez/okfpm';

const root = new OkfpmRootProject({ repository });

root.synth();
