/**
 * The trust tier of an OKF concept, from its current verification events (OKF v0.3, section 7).
 */
export type TrustTierName =
  'unverified' | 'machine-confirmed' | 'human-reviewed';

/**
 * Derives the trust tier of a concept from its `generated` and `verified` frontmatter.
 *
 * Only current events count: those whose `at` is equal to or later than `generated.at`, or
 * every event when `generated` is absent. An event without a valid `by` and `at`, or whose
 * time cannot be compared, never counts. No current event is `unverified`; current events
 * from actors without the `human:` scheme only are `machine-confirmed`; a current event from
 * a `human:` actor is `human-reviewed`.
 */
export class TrustTier {
  /**
   * The tier of a concept reviewed by a person.
   */
  public static readonly HUMAN_REVIEWED: TrustTierName = 'human-reviewed';

  private static readonly HUMAN_SCHEME = 'human:';
  private static readonly DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
  private static readonly DATE_TIME =
    /^\d{4}-\d{2}-\d{2}[Tt ]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2})$/;

  /**
   * Derives the trust tier of a concept.
   *
   * @param frontmatter the frontmatter of the concept
   */
  public of(frontmatter: Readonly<Record<string, unknown>>): TrustTierName {
    const actors = this.currentActors(frontmatter);
    if (actors.length === 0) {
      return 'unverified';
    }
    return actors.some((actor) => actor.startsWith(TrustTier.HUMAN_SCHEME))
      ? TrustTier.HUMAN_REVIEWED
      : 'machine-confirmed';
  }

  private currentActors(
    frontmatter: Readonly<Record<string, unknown>>
  ): string[] {
    const generated = frontmatter.generated;
    let since = Number.NEGATIVE_INFINITY;
    if (generated !== undefined && generated !== null) {
      const at = this.isRecord(generated) ? this.time(generated.at) : undefined;
      if (at === undefined) {
        return [];
      }
      since = at;
    }
    const actors: string[] = [];
    for (const event of this.events(frontmatter.verified)) {
      const at = this.time(event.at);
      if (typeof event.by === 'string' && at !== undefined && at >= since) {
        actors.push(event.by.trim());
      }
    }
    return actors;
  }

  private events(value: unknown): Record<string, unknown>[] {
    if (Array.isArray(value)) {
      return value.filter((event) => this.isRecord(event));
    }
    return this.isRecord(value) ? [value] : [];
  }

  private time(value: unknown): number | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }
    const text = value.trim();
    if (TrustTier.DATE_ONLY.test(text)) {
      return Date.parse(`${text}T00:00:00Z`);
    }
    if (!TrustTier.DATE_TIME.test(text)) {
      return undefined;
    }
    const time = Date.parse(text.replace(' ', 'T'));
    return Number.isNaN(time) ? undefined : time;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
