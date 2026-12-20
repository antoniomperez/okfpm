import { Application } from './cli/application.js';

process.exitCode = await Application.create().run(process.argv);
