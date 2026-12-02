type Bucket = { count: number; resetAt: number };

// shortcut: memória por instância; em serverless cada instância conta separada. Subir pra Redis/Upstash se houver abuso real.
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5000;

export function isRateLimited(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): boolean {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (buckets.size >= MAX_BUCKETS) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
      if (buckets.size >= MAX_BUCKETS) buckets.clear();
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}

export function resetRateLimits(): void {
  buckets.clear();
}
