interface RateLimitEntry {
  count: number;
  resetTime: number;
}

const store = new Map<string, RateLimitEntry>();

export default class RateLimiter {
  static check(identifier: string, action: string, maxAttempts = 5, windowMs = 15 * 60 * 1000) {
    const key = `${action}:${identifier}`;
    const now = Date.now();
    const entry = store.get(key);

    if (!entry || now > entry.resetTime) {
      store.set(key, { count: 1, resetTime: now + windowMs });
      return { allowed: true, remaining: maxAttempts - 1 };
    }

    if (entry.count >= maxAttempts) {
      return { allowed: false, remaining: 0, resetTime: entry.resetTime };
    }

    entry.count++;
    return { allowed: true, remaining: maxAttempts - entry.count };
  }

  static recordFailure(identifier: string, action: string) {
    const key = `${action}:${identifier}`;
    const entry = store.get(key);
    if (entry) {
      entry.count++;
    }
  }

  static reset(identifier: string, action: string) {
    const key = `${action}:${identifier}`;
    store.delete(key);
  }
}