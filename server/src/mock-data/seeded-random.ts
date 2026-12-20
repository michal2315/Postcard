/**
 * A small predictable random number generator (mulberry32).
 * The same seed always produces the same mock data, so the app looks
 * the same after every restart.
 */
export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** A number from 0 (inclusive) to 1 (exclusive). */
  nextFraction(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let mixed = this.state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  }

  /** A whole number from `minimum` to `maximum`, both included. */
  integerBetween(minimum: number, maximum: number): number {
    return minimum + Math.floor(this.nextFraction() * (maximum - minimum + 1));
  }

  /** True roughly `probability` of the time (0 to 1). */
  chance(probability: number): boolean {
    return this.nextFraction() < probability;
  }

  pickOne<Item>(items: readonly Item[]): Item {
    return items[Math.floor(this.nextFraction() * items.length)]!;
  }

  /** Picks by weight, e.g. `{ bug: 4, idea: 1 }` picks "bug" four times as often. */
  pickWeighted<Key extends string>(weights: Record<Key, number>): Key {
    const entries = Object.entries(weights) as [Key, number][];
    const totalWeight = entries.reduce((sum, [, weight]) => sum + weight, 0);
    let remaining = this.nextFraction() * totalWeight;
    for (const [key, weight] of entries) {
      remaining -= weight;
      if (remaining < 0) {
        return key;
      }
    }
    return entries[entries.length - 1]![0];
  }

  /** A random id that looks like a UUID. */
  uuid(): string {
    const hexDigits = Array.from({ length: 32 }, () => this.integerBetween(0, 15).toString(16)).join('');
    return [
      hexDigits.slice(0, 8),
      hexDigits.slice(8, 12),
      `4${hexDigits.slice(13, 16)}`,
      hexDigits.slice(16, 20),
      hexDigits.slice(20, 32),
    ].join('-');
  }

  /** A timestamp somewhere in the last `days` days, during working hours. */
  timestampInLastDays(days: number, now: Date): string {
    const daysAgo = this.integerBetween(0, days - 1);
    const timestamp = new Date(now);
    timestamp.setDate(timestamp.getDate() - daysAgo);
    timestamp.setHours(this.integerBetween(8, 18), this.integerBetween(0, 59), this.integerBetween(0, 59), 0);
    if (timestamp > now) {
      timestamp.setTime(now.getTime() - this.integerBetween(1, 120) * 60_000);
    }
    return timestamp.toISOString();
  }
}

/** Adds seconds to an ISO timestamp. */
export function addSeconds(isoTimestamp: string, seconds: number): string {
  return new Date(new Date(isoTimestamp).getTime() + seconds * 1000).toISOString();
}
