// The phone's estimate of the database clock (docs/tech/05#clock). Display only: countdowns and
// which beat to show. Scoring never uses it; the server stamps every answer (ADR-0004).

export interface ClockSample {
  /** Local time the request was sent (ms). */
  sentAt: number;
  /** Local time the reply arrived (ms). */
  receivedAt: number;
  /** The database's now() in the reply (epoch ms). */
  serverNow: number;
}

/** How many recent samples to keep: enough to find a fast one, few enough to follow drift. */
export const CLOCK_SAMPLES = 5;

/** Adds a sample, keeping the most recent few. Impossible samples are ignored. */
export function addSample(samples: readonly ClockSample[], sample: ClockSample): ClockSample[] {
  if (!(sample.receivedAt >= sample.sentAt) || !Number.isFinite(sample.serverNow)) {
    return [...samples];
  }
  return [...samples, sample].slice(-CLOCK_SAMPLES);
}

/**
 * Server time minus local time, from the sample with the fastest round trip: the reply could
 * have been stamped anywhere in the trip, so the shortest trip has the smallest error. The
 * server is assumed to have stamped it halfway. Zero until the first sample.
 */
export function offsetFrom(samples: readonly ClockSample[]): number {
  let best: ClockSample | null = null;
  for (const sample of samples) {
    if (!best || sample.receivedAt - sample.sentAt < best.receivedAt - best.sentAt) best = sample;
  }
  if (!best) return 0;
  return Math.round(best.serverNow - (best.sentAt + best.receivedAt) / 2);
}

/** A small stateful wrapper for the room runtime. */
export class ServerClock {
  private samples: ClockSample[] = [];
  private offset = 0;

  record(sample: ClockSample): void {
    this.samples = addSample(this.samples, sample);
    this.offset = offsetFrom(this.samples);
  }

  /** Estimated database time for a local time (default: now). */
  now(local: number = Date.now()): number {
    return local + this.offset;
  }

  get offsetMs(): number {
    return this.offset;
  }
}
