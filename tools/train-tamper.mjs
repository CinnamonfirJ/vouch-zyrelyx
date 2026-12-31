import { mkdirSync, writeFileSync } from "node:fs";
import {
  trainIsolationForest,
  simulatedData,
  anomalyScore,
} from "../lib/analytics.mjs";
const { normal, odd } = simulatedData(),
  model = trainIsolationForest(normal.slice(0, 600)),
  calibration = normal
    .slice(600, 800)
    .map((x) => anomalyScore(model, x))
    .sort((a, b) => a - b),
  threshold = calibration[Math.floor(calibration.length * 0.99)];
const fp = normal
    .slice(800)
    .filter((x) => anomalyScore(model, x) > threshold).length,
  tp = odd.filter((x) => anomalyScore(model, x) > threshold).length;
mkdirSync("public/models", { recursive: true });
writeFileSync(
  "public/models/tamper.json",
  JSON.stringify({
    ...model,
    threshold,
    training:
      "600 synthetic normal training samples; 200 synthetic calibration samples",
    features: ["temperature", "delta_c", "motion", "lid_open", "gap_seconds"],
  }),
);
writeFileSync(
  "docs/ML-RESULTS.json",
  JSON.stringify(
    {
      data: "synthetic only",
      testNormal: 200,
      testAnomalous: 100,
      falsePositives: fp,
      truePositives: tp,
      recall: tp / 100,
      falsePositiveRate: fp / 200,
      threshold,
    },
    null,
    2,
  ),
);
console.log({ falsePositives: fp, truePositives: tp });
