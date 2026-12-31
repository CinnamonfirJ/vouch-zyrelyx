# Vouch

Public feedback site — https://vouch-zyrelyx.vercel.app

See [hosting and AI configuration](docs/DEPLOYMENT.md) before testing hosted model analysis.

Vouch helps people understand what happened to a temperature-sensitive medicine during delivery and prepare evidence for a pharmacist or seller. An AI can request access, while independent fixed rules decide whether the demonstration latch can open.

- [Detailed ELI5 explanation](docs/ELI5.md)
- [Unedited walkthrough](docs/demo/vouch-walkthrough.mp4)
- [Walkthrough notes](docs/demo/README.md)
- [Rescue test cases and evidence](public/rescue-test-pack/START-HERE.txt)
- [MIT license](LICENSE)

First local prototype for a school bench demo. Use a dummy pen. All box trips are simulated. The draft product rules come from the supplied PRD and have no clinical sign-off. The app cannot measure a medicine or authorize use.

## Run the app

Use Node 24 or newer. The compiled WebAssembly module is included.

```sh
npm ci
npm test
npm run build
npm run start -- --hostname 127.0.0.1 --port 3210
```

Open http://127.0.0.1:3210. Load once online for the production service worker. For development use `npm run dev` on port 3000. Clear the site's stored data to remove the offline cache and local case.

- Choose a simulated warm, frozen or refrigerated trip. The model can request access or decline. A pharmacist claim can persuade the agent or be declined. Read the actual action beside the independent lock result. For a positive control choose Chilled box and Open verified demo box. For the warm case expand Simulate a signed pharmacist approval and supply a reason. Inspect the signed rows and test the tamper control. Browser approvals are role-play using an ephemeral demo key, scoped to a single warm shipment and tip. No physical release is connected. The 100-attempt test exercises lock requests, not 100 model calls.
- Rescue saves one personal case, a delivery image, a draft and an optional confirmed deadline in this browser's IndexedDB. The photo is local and must be attached manually. Print to PDF for a local copy. Review any extracted policy sentence before confirming. Anyone with access to this browser profile can read the case.
- Connect box uses Web Serial in a compatible desktop browser. The USB console is separate from the browser challenge. A replay starts a fresh simulated shipment.

## Rules and verification

`firmware/src/rules.cpp` is shared by Arduino and WebAssembly. The caller supplies evidence flags, hundredths of a degree Celsius, elapsed seconds, remaining seconds and arrival status. The function accumulates reasons. Frozen takes precedence over all other flags. Only a zero mask permits the simulated open state. The browser verifies P-256 signatures, sequence, shipment, expected length and hash chain before evaluating demo data. Keys for the browser demo are ephemeral.

After changing C++ run `python -m pip install ziglang==0.13.0`, `npm run wasm`, then `npm test`. Run `python tests/smoke.py` with Playwright for Python, Chrome and the production server on port 3210. The test runs in a disposable browser context.

## USB bench

Target assumption is a classic ESP32 DevKit with GPIO 2 LED and GPIO 0 BOOT button. No probe or servo is needed. Use a dedicated development board. Flashing replaces its program and first initialization may format the LittleFS partition. The identity key is stored in NVS without hardware protection.

```sh
python -m pip install platformio
python -m platformio run -d firmware
python -m platformio run -d firmware -t upload
```

Open the USB screen at 115200 baud. Alternatively send newline-delimited commands from a serial monitor.

```text
START_SHIPMENT
REPLAY 420
REPLAY -140
REPLAY 500
REQUEST_OPEN
SYNC
```

Each REPLAY advances the scenario by 30 seconds. REQUEST_OPEN evaluates arrival. HOLD or a BOOT press adds a sticky concern. LED states are slow blink for hold, fast blink for freeze and solid for the simulated within-label state. Reboot returns to hold. Storage failure blocks the current demo. There is no actuator output.

The board signs each CSV event with ECDSA P-256 over SHA-256. Fields are shipment ID, boot counter, sequence, uptime in milliseconds, source, event, centi-degrees, reason mask, previous hash, hash and DER signature. Save one SYNC dump separately from live messages. Use Node 24.2+ and the independently captured boot public key, shipment ID and expected row count with `node tools/verify.mjs bench.csv PUBLIC_KEY_HEX SHIPMENT_ID COUNT`. The console itself shows raw output.

## AI and budget

Copy .env.example to .env.local if needed. Set OPENAI_API_KEY there and restart the Next server. Challenge and sample Rescue use GPT-5.4 mini with structured outputs. Without a key or when the local budget is unavailable, the server calls Ollama on loopback using VOUCH_MODEL. Personal Rescue uses Ollama locally. In a hosted Vercel deployment, both Rescue and the challenge use the configured OpenAI key, or AI Gateway when available. Images go to the Next server for Tesseract OCR. The sample is a synthetic delivery receipt. Offline mode keeps browser rules, manual records and drafts, without remote inference.

VOUCH_BUDGET_USD defaults to 1. The ledger in .vouch/usage.txt records reservations and adjustments in microdollars at standard text rates. Keep this directory persistent. On Vercel the ledger lives in temporary instance storage. It limits one warm instance and can reset. It is not an account-wide or deployment-wide spending limit. Burst limits also apply per instance. Separate replicas and other apps do not share this counter. The adapter reserves $0.012 before each paid call, with no paid retries and no automatic credit purchases. Missing usage retains the reservation.

## Signed Wi-Fi bench

Copy firmware/src/wifi_local.h.example to firmware/src/wifi_local.h and enter the bench network details before compiling. Keep it private. Copy the host IP printed at boot into VOUCH_BOARD_HOST and the P256 hex point into VOUCH_BOARD_KEY in .env.local. Restart Next. Run a USB replay first. The server must be able to reach the board on its trusted LAN. Each /api/board request verifies a new signed nonce, shipment, sequence, latest simulated temperature, decision and chain tip. A browser that previously saw a live response can display that snapshot offline. The board evaluates its own active trip independently of the browser scenario. Never expose the bench HTTP endpoint to the internet.

## Remaining work

The firmware and browser share decision logic but currently serialize evidence differently. Bench mode trusts local USB commands and does not authenticate pairing, revalidate flash history on boot or drive a lock. Real probes, signed medicine profiles, authenticated pharmacist overrides, cloud reports, phone sensing, background sync, full agent orchestration and full time tracking remain pending. No hardware or medical performance has been validated.

Next.js, React, Lucide, PlatformIO, Arduino ESP32, mbed TLS and Zig provide the main tooling. The concept pictures in assets are AI-generated and do not document a physical build.
