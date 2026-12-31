# Public feedback deployment

The site is deployed on Vercel at https://vouch-zyrelyx.vercel.app.

## Runtime

The challenge rules run in the visitor's browser. API routes run on Vercel with a 60-second function duration. Receipt OCR loads bundled Tesseract worker, WASM and English language files. Photo uploads are resized in the browser before transmission. The server accepts images up to 4 MB.

In production, both personal and sample Rescue use the hosted AI route. A client cannot force the server to contact a local Ollama service. The server calls OpenAI GPT-5.4 mini when OPENAI_API_KEY is configured. Otherwise it tries the same model through Vercel AI Gateway using the project's OIDC identity. AI Gateway requires available credit and account eligibility.

No model credential is sent to the browser. The source repository excludes .env.local, Vercel runtime credentials and private board network configuration.

## Set the OpenAI key

Store OPENAI_API_KEY as a sensitive production environment variable in this Vercel project, then redeploy. Local setup can use .env.local. Never commit the key.

VOUCH_BUDGET_USD defaults to 1. In a serverless deployment the temporary ledger limits one warm instance and resets when that instance is replaced. It is not a shared or guaranteed overall spending cap. Per-instance burst and concurrency checks reduce accidental repeats. Use the provider's balance and billing settings to control account spending. No automatic top-up is configured by this code.

## Deploy source changes

Use npm ci and npm test. Run npx vercel deploy --prod from this checkout once linked to the correct project.

This deployment was uploaded using Vercel CLI. Automatic GitHub deployment was not enabled because the Vercel GitHub integration did not have access to this repository. A Git push by itself does not update the live site.

## Verify

Run python tests/deployed.py https://vouch-zyrelyx.vercel.app to test actual public receipt OCR, a structured challenge decision and a generated Rescue claim. A missing or unfunded model credential will cause the model checks to fail. Do not treat a successful build or a working homepage as proof of live inference.

Uploads are processed in memory for text extraction. The personal case remains in the visitor's IndexedDB. AI analysis sends the incident, policy and extracted receipt text to the selected provider. Public feedback should use the included fictional cases.

