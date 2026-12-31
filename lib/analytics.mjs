export function forecast(rows, ambient = 30) {
  const readings = rows
    .filter((r) => r.type === "reading" && Number.isFinite(r.value))
    .slice(-20);
  if (readings.length < 4)
    return { available: false, reason: "At least four readings required" };
  const start = readings[0].time,
    features = readings.map((r) => [
      (r.time - start) / 60,
      Math.log(Math.max(0.01, ambient - r.value)),
    ]);
  const mean = features.reduce(
    (a, [x, y]) => [a[0] + x / features.length, a[1] + y / features.length],
    [0, 0],
  );
  const denominator = features.reduce((s, [x]) => s + (x - mean[0]) ** 2, 0);
  const k =
    -features.reduce((s, [x, y]) => s + (x - mean[0]) * (y - mean[1]), 0) /
    denominator;
  if (!Number.isFinite(k) || k <= 0 || readings.at(-1).value >= ambient)
    return { available: false, reason: "No stable warming curve" };
  const last = readings.at(-1).value;
  const minutes = (target) =>
    last >= target
      ? 0
      : target >= ambient
        ? null
        : Math.max(0, Math.log((ambient - last) / (ambient - target)) / k);
  return {
    available: true,
    ambient,
    minutesTo8: minutes(8),
    minutesTo30: minutes(30),
    method: "Newton warming curve, ambient assumption",
  };
}
let seed = 137;
function random() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
}
function tree(data, depth, max) {
  if (depth >= max || data.length <= 1) return { size: data.length };
  const dim = Math.floor(random() * data[0].length),
    vals = data.map((x) => x[dim]),
    min = Math.min(...vals),
    maxValue = Math.max(...vals);
  if (min === maxValue) return { size: data.length };
  const split = min + random() * (maxValue - min);
  return {
    dim,
    split,
    left: tree(
      data.filter((x) => x[dim] < split),
      depth + 1,
      max,
    ),
    right: tree(
      data.filter((x) => x[dim] >= split),
      depth + 1,
      max,
    ),
  };
}
const correction = (n) =>
  n <= 1
    ? 0
    : n === 2
      ? 1
      : 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n;
function depth(node, x, at = 0) {
  return node.size !== undefined
    ? at + correction(node.size)
    : depth(x[node.dim] < node.split ? node.left : node.right, x, at + 1);
}
export function trainIsolationForest(data, count = 48, size = 64) {
  seed = 137;
  return {
    size,
    trees: Array.from({ length: count }, () =>
      tree(
        Array.from(
          { length: size },
          () => data[Math.floor(random() * data.length)],
        ),
        0,
        Math.ceil(Math.log2(size)),
      ),
    ),
  };
}
export function anomalyScore(model, features) {
  return (
    2 **
    (-model.trees.reduce((s, t) => s + depth(t, features), 0) /
      model.trees.length /
      correction(model.size))
  );
}
export function freezePattern(rows) {
  const r = rows.filter(
    (r) => r.type === "reading" && Number.isFinite(r.value),
  );
  for (let i = 2; i < r.length - 3; i++) {
    const dip = r[i].value < 0 && r[i].value < r[i - 1].value,
      jump = r[i + 1].value - r[i].value > 0.15;
    const flat =
      Math.max(...r.slice(i + 1, i + 4).map((x) => x.value)) -
        Math.min(...r.slice(i + 1, i + 4).map((x) => x.value)) <
      0.25;
    if (dip && jump && flat) return { detected: true, seq: r[i].seq };
  }
  return { detected: false };
}
export function simulatedData() {
  seed = 218;
  const normal = Array.from({ length: 1000 }, () => [
    2 + random() * 6,
    (random() - 0.5) * 0.2,
    random() * 2,
    0,
    30 + Math.floor(random() * 10),
  ]);
  const odd = Array.from({ length: 100 }, () => [
    random() < 0.5 ? -3 + random() : 25 + random() * 15,
    2 + random() * 4,
    10 + random() * 20,
    1,
    180 + random() * 500,
  ]);
  return { normal, odd };
}
