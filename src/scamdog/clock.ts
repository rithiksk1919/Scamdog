const HOUR_MS = 60 * 60 * 1000;

/**
 * A pretend clock. The demo can jump forward 48 or 72 hours with a button
 * click instead of waiting days, and tests get exact, repeatable times.
 */
export class SimClock {
  private current: number;

  constructor(startMs: number = Date.UTC(2026, 0, 15, 9, 0, 0)) {
    this.current = startMs;
  }

  now(): number {
    return this.current;
  }

  advanceHours(hours: number): void {
    if (hours < 0) throw new Error('The clock only moves forward.');
    this.current += hours * HOUR_MS;
  }
}

export function hoursToMs(hours: number): number {
  return hours * HOUR_MS;
}
