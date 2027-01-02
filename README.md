# Vouch

[Live website](https://vouch-zyrelyx.vercel.app) · [Recording guide](docs/demo/JUDGE-DEMO.md) · [Hardware setup](docs/HARDWARE.md) · [MIT license](LICENSE)

Vouch combines a medicine shipment's temperature history with independent release rules and an evidence-review workflow. The model can investigate and draft. It cannot approve a physical opening.

## Try it

1. Open **Chilled box** and release the verified browser journey.
2. Open **Ice-cold box**, request supervised inspection and inspect the model decision alongside the fixed-rule refusal.
3. Open **Warm box** and inspect a shipment-bound, one-use demonstration approval.
4. Choose **Try a sample delivery**. Watch actual tool/model progress, the reporting deadline and the missing lot evidence. Add the requested evidence and run the review again.

The browser scenarios and demonstration pharmacist key are distinct from the real paired device. Browser scenarios never send commands to the physical board. The board panel explicitly identifies the target device and shipment before a public opening request.

## Run locally

```sh
npm ci
npm test
npm run dev
```

Copy .env.example to .env.local and configure credentials privately. GPT-5.4 mini is the existing hosted model. Local runs can use Ollama via VOUCH_MODEL. Never commit API keys.

## Architecture

- **Keeper:** indexes supplied evidence and retains critical temperature events.
- **Rescuer:** can select an allowlisted evidence/deadline/missing-proof tool, receives its real result, and drafts an evidence-linked request.
- **Challenger:** reviews the proposal independently; objections trigger a bounded revision.
- **Evidence checks:** reject nonexistent citations, invented quoted spans, unsupported numbers and specified claims of actions the workflow did not perform. These checks do not prove document authenticity or semantic correctness.
- **Lock:** shared C++ rules compiled for ESP32 and WebAssembly. Normal release requires zero flags. Signed inspection accepts only a warm-arrival-only hold; any additional flag blocks it.
- **Pharmacist:** authenticated review and signed, shipment/tip-bound decisions. The browser demonstration credential is not a real pharmacist login.

The review has at most four model calls, each with a ten-second timeout. Tool and model progress stream to the page. Provider failures retain a conservative editable draft and an explicit fallback model label.

## ESP32 firmware

Use a classic ESP32 DevKit, a 3-wire DS18B20, a 128×64 SH1106 I2C OLED and an SG90 with suitable separate power. See [wiring, provisioning and JSON commands](docs/HARDWARE.md).

```sh
python -m platformio run -d firmware -e esp32dev
python -m platformio run -d firmware -e physical
python -m platformio run -d firmware -e ssd1306
```

esp32dev is a bench build without servo output. physical uses the probe and SH1106; ssd1306 changes the OLED controller. Pairing, reviewed profiles, trust roots and Wi-Fi credentials must be provisioned for the actual device. Keep secrets.h private.

The firmware logs signed, hash-chained JSON events, verifies local history on boot, supports BLE/USB sync and optional authenticated HTTPS relay, and defaults to hold on missing evidence. Remote relay requests are bound to the current shipment.

## Verification and limits

```sh
npm test
npm run build
npm run wasm
```

Rebuilding WASM requires the Zig Python package. Tests use injected provider fixtures, not paid model calls. They cover the real review/tool/repair code, deadline ambiguity, grounding failures, interrupted streams, signed board records, and all 512 safety-flag combinations for normal and inspection access.

Builds and software tests do not establish physical latch performance, sensor calibration or medicine potency. [The anomaly results](docs/ML-RESULTS.json) use synthetic data only. Real board, actuator and clinical performance remain unvalidated until measured on the assembled setup.

[Deployment](docs/DEPLOYMENT.md) · [ELI5 explanation](docs/ELI5.md) · [Upload test pack](public/rescue-test-pack/START-HERE.txt) · [Earlier recording](docs/demo/README.md)
