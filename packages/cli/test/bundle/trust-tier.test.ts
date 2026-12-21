import { describe, expect, it } from 'vitest';
import { TrustTier } from '../../src/bundle/trust-tier.js';

describe('TrustTier', () => {
  const trust = new TrustTier();
  const generated = { by: 'tool/1.0', at: '2026-06-30T14:00:00Z' };

  it('is unverified without verification events', () => {
    expect(trust.of({ type: 'Guide', generated })).toBe('unverified');
  });

  it('is human-reviewed with a current event by a human: actor', () => {
    expect(
      trust.of({
        generated,
        verified: [
          { by: 'process:ci', at: '2026-07-01T00:00:00Z' },
          { by: 'human:ada', at: '2026-06-30T14:00:00Z' },
        ],
      })
    ).toBe('human-reviewed');
  });

  it('is machine-confirmed with current events by other actors only', () => {
    expect(
      trust.of({
        generated,
        verified: [{ by: 'team:data', at: '2026-07-01T00:00:00+02:00' }],
      })
    ).toBe('machine-confirmed');
  });

  it('ignores events older than generated.at', () => {
    expect(
      trust.of({
        generated,
        verified: [{ by: 'human:ada', at: '2026-06-30T13:59:59Z' }],
      })
    ).toBe('unverified');
  });

  it('counts every event without generated and accepts a single mapping and dates', () => {
    expect(trust.of({ verified: { by: 'human:ada', at: '2026-01-01' } })).toBe(
      'human-reviewed'
    );
  });

  it('ignores events without a valid by or at and an unreadable generated.at', () => {
    expect(
      trust.of({
        generated,
        verified: [
          { by: 'human:ada', at: 'yesterday' },
          { at: '2026-07-01T00:00:00Z' },
          'human:ada',
        ],
      })
    ).toBe('unverified');
    expect(
      trust.of({
        generated: { at: 'soon' },
        verified: [{ by: 'human:ada', at: '2026-07-01T00:00:00Z' }],
      })
    ).toBe('unverified');
  });
});
