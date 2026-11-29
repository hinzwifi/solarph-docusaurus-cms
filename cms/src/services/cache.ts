/**
 * Bounded in-memory LRU cache with TTL expiration.
 * Uses no background timers (lazy eviction on read/write) to prevent timer leaks.
 */
export class LruCache<V> {
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;
  private readonly store = new Map<string, {value: V; expiresAt: number}>();

  constructor(maxEntries = 200, defaultTtlMs = 30_000) {
    this.maxEntries = Math.max(10, maxEntries);
    this.defaultTtlMs = Math.max(1000, defaultTtlMs);
  }

  get(key: string): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V, ttlMs = this.defaultTtlMs): void {
    const now = Date.now();
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      // First prune expired entries
      for (const [k, v] of this.store.entries()) {
        if (v.expiresAt <= now) {
          this.store.delete(k);
        }
      }
      // If still full, evict least-recently-used entry
      while (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey === undefined) break;
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {value, expiresAt: now + ttlMs});
  }

  invalidate(key: string): void {
    this.store.delete(key);
  }

  invalidatePrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}
