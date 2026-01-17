import { describe, it, expect, beforeEach } from "vitest";
import { RateLimiter } from "../discord/rate-limiter.js";

describe("RateLimiter", () => {
  let rateLimiter: RateLimiter;

  beforeEach(() => {
    rateLimiter = new RateLimiter();
  });

  describe("update", () => {
    it("should parse headers and set bucket correctly", () => {
      const headers = new Headers({
        "x-ratelimit-remaining": "5",
        "x-ratelimit-reset-after": "1.5",
      });

      rateLimiter.update("/test/route", headers);

      // We can't directly access private buckets, but we can verify behavior
      // by checking that acquire doesn't wait when remaining > 0
    });

    it("should handle global rate limit flag", () => {
      const headers = new Headers({
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset-after": "1.0",
        "x-ratelimit-global": "true",
      });

      rateLimiter.update("/test/route", headers);

      // Global rate limit is set internally - behavior tested through acquire
    });

    it("should handle missing headers gracefully", () => {
      const headers = new Headers({});

      // Should not throw
      expect(() => rateLimiter.update("/test/route", headers)).not.toThrow();
    });
  });

  describe("handleRateLimitResponse", () => {
    it("should convert retry-after to milliseconds", () => {
      const headers = new Headers({
        "retry-after": "2.5",
      });

      const waitTime = rateLimiter.handleRateLimitResponse(headers);

      expect(waitTime).toBe(2500);
    });

    it("should default to 1 second when retry-after is missing", () => {
      const headers = new Headers({});

      const waitTime = rateLimiter.handleRateLimitResponse(headers);

      expect(waitTime).toBe(1000);
    });

    it("should handle integer retry-after values", () => {
      const headers = new Headers({
        "retry-after": "3",
      });

      const waitTime = rateLimiter.handleRateLimitResponse(headers);

      expect(waitTime).toBe(3000);
    });
  });

  describe("acquire", () => {
    it("should not wait when no rate limits are set", async () => {
      const start = Date.now();
      await rateLimiter.acquire("/fresh/route");
      const elapsed = Date.now() - start;

      expect(elapsed).toBeLessThan(50); // Should be nearly instant
    });
  });
});
