# Public feedback deployment

The site is deployed on Vercel at https://vouch-zyrelyx.vercel.app.

## Runtime

The challenge rules run in the visitor's browser. API routes run on Vercel with a 60-second function duration. Receipt OCR loads bundled Tesseract worker, WASM and English language files. Photo uploads are resized in the browser before transmission. The server accepts images up to 4 MB.

In production, both personal and sample Rescue use the hosted AI route. A client cannot force the server to contact a local Ollama service. The server calls OpenAI GPT-5.4 mini when OPENAI_API_KEY is configured. Otherwise it tries the same model through Vercel AI Gateway using the project's OIDC identity. AI Gateway requires available credit and account eligibility.

No model credential is sent to the browser. The source repository excludes .env.local, Vercel runtime credentials and private board network configuration.

## Set the OpenAI key

Store OPENAI_API_KEY as a sensitive production environment variable in this Vercel project, then redeploy. Local setup can use .env.local. Never commit the key.

VOUCH_BUDGET_USD defaults to 1. When Supabase is configured on Vercel, reservations and usage adjustments use the atomic reserve_vouch_budget database function. Without that configuration the ledger uses instance-local temporary storage and can reset. Per-instance burst and concurrency checks also apply. The cap covers this application's recorded calls, not other applications using the key. No automatic top-up is configured.

## Deploy source changes

Use npm ci and npm test. Run npx vercel deploy --prod from this checkout once linked to the correct project.

This deployment was uploaded using Vercel CLI. Automatic GitHub deployment was not enabled because the Vercel GitHub integration did not have access to this repository. A Git push by itself does not update the live site.

## Verify

Run python tests/deployed.py https://vouch-zyrelyx.vercel.app --allow-paid to test public OCR and live model integration. This is opt-in and spends inference credit. npm test uses injected provider fixtures and makes no paid calls. Do not treat a successful build or a working homepage as proof of live inference.

Rescue streams NDJSON progress from /api/agents, with a final checked result. It permits at most four model calls with ten-second timeouts. Deadline calculations require an explicit delivery-based policy window and a timezone-bearing delivery timestamp. Unsupported business-day and conflicting windows remain unconfirmed.

The optional public board panel reads a registered, approved device from VOUCH_PUBLIC_DEVICE_ID and verifies its signed relay snapshot. Opening requests name that exact device and shipment. Deploy the updated firmware as well as the site: its relay nonce now carries the shipment ID, so an older firmware build intentionally will not act on the new relay requests.

Uploads are processed in memory for text extraction. The personal case remains in the visitor's IndexedDB. AI analysis sends the incident, policy and extracted receipt text to the selected provider. Public feedback should use the included fictional cases.

