interface RateLimitBucket {
  remaining: number;
  resetAt: number;
}

export class RateLimiter {
  private buckets: Map<string, RateLimitBucket> = new Map();
  private globalResetAt: number = 0;

  async acquire(route: string): Promise<void> {
    // Check global rate limit
    const now = Date.now();
    if (now < this.globalResetAt) {
      const waitTime = this.globalResetAt - now;
      await this.sleep(waitTime);
    }

    // Check route-specific bucket
    const bucket = this.buckets.get(route);
    if (bucket && bucket.remaining === 0 && Date.now() < bucket.resetAt) {
      const waitTime = bucket.resetAt - Date.now();
      await this.sleep(waitTime);
    }
  }

  update(route: string, headers: Headers): void {
    const remaining = parseInt(headers.get("x-ratelimit-remaining") || "1", 10);
    const resetAfter = parseFloat(headers.get("x-ratelimit-reset-after") || "0");
    const resetAt = Date.now() + resetAfter * 1000;

    this.buckets.set(route, { remaining, resetAt });

    // Check for global rate limit
    if (headers.get("x-ratelimit-global") === "true") {
      this.globalResetAt = resetAt;
    }
  }

  handleRateLimitResponse(headers: Headers): number {
    const retryAfter = parseFloat(headers.get("retry-after") || "1");
    return retryAfter * 1000;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
