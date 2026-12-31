// A per-instance burst guard, not an account-wide spending counter.
const visitors = new Map();
let active = 0;
export function admit(req, maximum) {
  // Count each route separately, so trying the challenge never blocks Rescue.
  const key =
      new URL(req.url).pathname +
      " " +
      (req.headers.get("x-vercel-forwarded-for") ||
        req.headers.get("x-forwarded-for") ||
        "local"),
    now = Date.now();
  for (const [ip, v] of visitors) if (v.until < now) visitors.delete(ip);
  const old = visitors.get(key) || { until: now + 60000, count: 0 };
  if (active >= 3 || old.count >= maximum) return null;
  old.count++;
  visitors.set(key, old);
  active++;
  return () => {
    active = Math.max(0, active - 1);
  };
}
