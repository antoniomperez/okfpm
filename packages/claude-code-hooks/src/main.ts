import { HookApplication } from './hook-application.js';
import { StandardInput } from './standard-input.js';

process.exitCode = await HookApplication.create().run(
  process.argv[2],
  await new StandardInput(process.stdin).read(),
  { stdout: process.stdout, stderr: process.stderr }
);
