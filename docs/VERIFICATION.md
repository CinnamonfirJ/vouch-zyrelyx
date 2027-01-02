# Verification for the judge demo update

This file distinguishes software checks from live-model and physical evidence. The update does not establish medicine potency or clinical performance.

## Executed without paid inference

- `npm test`: 23 tests passed. Provider responses in review tests are injected fixtures.
- Opening authorization: all 512 combinations of the nine safety flags checked for both normal and inspection access, with JavaScript/C++-WASM parity. Normal access requires mask 0; inspection requires mask 4 exactly.
- Review regressions: real tool dispatch, rejected quotation followed by repair, independent reviewer objection followed by revision, retained critical freezing evidence, unsupported numbers, invented completed actions and model outage.
- Policy regressions: paraphrased day windows, timezone conversion, purchase versus delivery triggers, business-day uncertainty, conflicting windows, and quotes absent from the policy.
- Stream regressions: split UTF-8, split NDJSON lines, explicit errors and missing final results.
- Signed board status: registered identity, source, temperature units, freshness and altered-record rejection.
- `python tests/demo-flow.py http://127.0.0.1:3212`: browser regression passed with explicitly stubbed inference responses. It exercises positive release, frozen refusal, sample inspection, isolation from physical board requests, streamed Rescue, added lot evidence, delivery timezone and PDF download. OCR uses the real application route.
- The actual `/api/agents` HTTP stream and conservative fallback were checked on a separate server with paid inference disabled.

## Build checks

The Next.js production build and PlatformIO `esp32dev` and `physical` builds are checked for this change. The firmware build produces binaries; it does not demonstrate an assembled actuator. `public/rules.wasm` was regenerated from the C++ source with the exported opening predicate.

## Still needs direct evidence

- A fresh hosted-model run on the deployed version. The opt-in recorder and `tests/deployed.py --allow-paid` can capture this; they were not run as paid checks during this update.
- Flashing the assembled ESP32, measuring probe response/calibration and checking lid/bolt geometry, servo power and power-loss behavior.
- An end-to-end real pharmacist credential, board trust-root and physical approval demonstration.
- An independently prepared evaluation set, baseline comparisons, real sensor anomaly data and operator feedback. The anomaly model's published results remain synthetic-only.

The recording guide is [JUDGE-DEMO.md](demo/JUDGE-DEMO.md). A browser approval is visibly a demonstration credential. A public board request is explicitly addressed to its actual device and shipment and remains subject to the device's rules.
