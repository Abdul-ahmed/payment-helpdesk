// Fixed window: each key gets `max` requests, and every count clears when the window ends.
// Clearing the whole map also keeps it from growing forever.
export class RateLimiter {
  private counts = new Map<string, number>();
  private windowEndsAt = 0;
  private max: number;
  private windowMs: number;

  constructor(max: number, windowMs: number) {
    this.max = max;
    this.windowMs = windowMs;
  }

  /** Returns 0 when the request is allowed, or the seconds to wait when it is not. */
  check(key: string, now = Date.now()): number {
    if (now >= this.windowEndsAt) {
      this.counts.clear();
      this.windowEndsAt = now + this.windowMs;
    }
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    return count <= this.max ? 0 : Math.ceil((this.windowEndsAt - now) / 1000);
  }
}
