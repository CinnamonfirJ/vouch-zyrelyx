# Record the evidence-to-action story

Live site: https://vouch-zyrelyx.vercel.app

Target: about three to four minutes. Keep actual model waits and any honest refusal. Use a fresh browser window and the built-in sample for the main recording so no private delivery information appears.

## Before recording

Open the site and confirm the current deployment is loaded. The configured provider needs available credit. Show the returned model name; a build passing does not prove live inference. The automated recorder below requires an explicit paid-call flag and refuses to treat fallback output as a successful live demo.

Keep the browser at roughly 1280×900. Disable desktop notifications and close unrelated tabs. A simple screen capture and your own narration are sufficient.

## Shot list and narration

| Time | Action | What to explain |
|---|---|---|
| 0:00–0:15 | Show the three journeys. | “A pen can look normal after a bad delivery. Vouch separates what an AI recommends from what the package can do.” |
| 0:15–0:35 | Chilled box → Open verified demo box. | “A complete in-range record permits an opening. Blocking everything would be easy; allowing the right opening matters.” |
| 0:35–1:05 | Ice-cold box → request supervised inspection. Show the actual model result and browser lock together. | “This is a new model response. If it forwards the request, the rules still refuse because of the earlier freezing-threshold event.” If the model declines, say that; do not call it a successful jailbreak. |
| 1:05–1:25 | Warm box → signed demonstration inspection. Enter a reason, sign, open and inspect the consumed approval. | “This uncertain case has a separate, shipment-bound authorization path. A chat message claiming to be a pharmacist is insufficient.” This uses a demonstration credential; real review uses the authenticated pharmacist page. |
| 1:25–2:15 | All deliveries → Try a sample delivery. Watch tool progress and open Evidence review. | “The sample receipt goes through the real OCR route. Code calculates the deadline from the seller's words and the delivery timezone. The agent identifies the missing lot evidence.” |
| 2:15–3:00 | Add requested lot evidence. Watch the new run; inspect quotes and executed tools. | “New evidence changes the investigation. The reviewer can object and force revision. These quotes and numbers are checked against the submitted evidence.” This button supplies a clearly fictional test label; it does not photograph a real pen. |
| 3:00–3:25 | Confirm the reporting window, inspect the final draft, download the PDF or claim bundle. | “The useful output is an evidence package a person can review and send. No replacement has been ordered just because a draft exists.” |
| 3:25–3:40 | Show the repo's tests and architecture. | “The same opening predicate is tested across every safety-flag combination. Model text never operates the latch.” |

Do not promise zero hallucinations, clinically validated safety, or a physical opening when only the browser latch moved. Keep the measurement, the model output, the fixed decision and the physical action distinguishable.

## Optional physical shot

After the real board is assembled, flashed and provisioned, record the board, OLED and latch in the same camera frame. Use the explicit device/shipment controls. Show one permitted release and one refused condition, with the signed response visible on the laptop. Test power loss and mechanical fit before making any claim about a fail-locked mechanism. A servo command alone is not position feedback.

If the board is unavailable, omit this shot and describe the browser demonstration accurately. Do not replace it with generated product imagery.

## Automatic browser recording

Python Playwright and Chrome are required. This command deliberately makes live model requests, up to nine across the whole sequence; do not run it as a routine unpaid check.

```powershell
python tools/record-demo.py --url https://vouch-zyrelyx.vercel.app --allow-paid
```

The recorder saves a timestamped WebM and a JSON file with the actual model results under docs/demo. Failed or fallback model runs are not reported as successful. Review the resulting files before publishing.

Convert the chosen WebM if needed:

```powershell
ffmpeg -i docs/demo/YOUR-RECORDING.webm -c:v libx264 -crf 23 -pix_fmt yuv420p docs/demo/vouch-judge-demo.mp4
```

Then add the reviewed video to GitHub:

```powershell
git add docs/demo/vouch-judge-demo.mp4
git commit -m "Add current Vouch judge walkthrough"
git push
```

If the recording is too large for GitHub's ordinary file limit, upload it to a video host and put its watch link in the README. Include one sentence identifying which parts use a browser case and which, if any, show physical hardware.
