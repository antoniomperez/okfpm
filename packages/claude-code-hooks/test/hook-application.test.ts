import { describe, expect, it } from 'vitest';
import { HookHandler } from '../src/handlers/hook-handler.js';
import { HookApplication } from '../src/hook-application.js';
import { HookInput, HookOutput } from '../src/hook-event.js';

class EchoHandler extends HookHandler {
  public readonly name = 'echo';

  public handle(input: HookInput): Promise<HookOutput> {
    if (input.hook_event_name === 'Fail') {
      return Promise.reject(new Error('handler failed'));
    }
    return Promise.resolve(
      input.hook_event_name ? { received: input.hook_event_name } : undefined
    );
  }
}

class Streams {
  public stdout = '';
  public stderr = '';
  public readonly out = { write: (text: string) => (this.stdout += text) };
  public readonly err = { write: (text: string) => (this.stderr += text) };
}

describe('HookApplication', () => {
  const application = new HookApplication([new EchoHandler()]);

  it('writes the decision of the handler as one JSON line', async () => {
    const streams = new Streams();
    expect(
      await application.run('echo', '{"hook_event_name":"Stop"}', {
        stdout: streams.out,
        stderr: streams.err,
      })
    ).toBe(0);
    expect(streams.stdout).toBe('{"received":"Stop"}\n');
  });

  it('writes nothing when the handler has no decision', async () => {
    const streams = new Streams();
    expect(
      await application.run('echo', '', {
        stdout: streams.out,
        stderr: streams.err,
      })
    ).toBe(0);
    expect(streams.stdout).toBe('');
  });

  it('reports unknown events, invalid input and failing handlers as non-blocking errors', async () => {
    for (const [event, input, message] of [
      ['unknown', '{}', 'unknown event "unknown"; expected one of echo'],
      ['echo', '[1]', 'the hook input is not a JSON object'],
      ['echo', '{"hook_event_name":"Fail"}', 'handler failed'],
    ]) {
      const streams = new Streams();
      expect(
        await application.run(event, input, {
          stdout: streams.out,
          stderr: streams.err,
        })
      ).toBe(1);
      expect(streams.stderr).toContain(message);
      expect(streams.stdout).toBe('');
    }
  });

  it('handles every event the plugin declares', () => {
    const names = (
      HookApplication.create() as unknown as { handlers: HookHandler[] }
    ).handlers.map((handler) => handler.name);
    expect(names).toEqual(['pre-tool-use', 'session-start', 'stop']);
  });
});
