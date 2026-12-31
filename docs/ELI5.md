# Vouch, explained simply

Imagine a special pen of medicine is travelling to your house. It needs careful storage, but you cannot see what happened inside the delivery van. When the parcel arrives, touching it only tells you how it feels right now.

A cold parcel might have frozen earlier. A warm parcel might have just warmed up. Vouch's idea is to keep a diary of the journey so people can ask better questions and get help.

## The box keeps a diary

The planned box has a little computer called an ESP32 and a temperature probe beside the pen. It can write down readings even when it has no internet. Other sensors can record movement and openings.

The computer signs its entries. Think of this as putting a special seal on each page. The software checks those seals and the order of the pages. If someone edits a reading, the check should reveal the change.

These records measure the space beside the pen. They do not measure the liquid sealed inside it.

## Three helpers read the story

Keeper collects the story and explains what is known.

Challenger asks what is missing. Is there a delivery receipt? A temperature reading? A picture of the lot number?

Rescuer helps prepare a message asking the seller or pharmacist for help. It can read a seller policy, find a reporting window and draft a claim for the person to review.

The current app implements these steps using OCR, fixed checks and model-assisted analysis. The full three-agent rescue loop is still being developed.

## The lock has its own rules

The AI can ask to open the box. A separate piece of fixed C++ code checks the record.

In the browser demonstration, three parcels show different stories.

- The warm parcel arrived above the refrigerated delivery range. It stays on hold.
- The icy parcel reached the freezing threshold at 03:14. It stays locked even if the conversation asks for opening.
- The chilled parcel has an intact refrigerated history. Its demonstration latch can open.

The same C++ rule function is compiled for the ESP32 and for the browser. The browser uses WebAssembly to run it.

A missing or contradictory AI decision sends no opening request. If a valid request arrives, the lock still makes its own decision.

## A pharmacist can review a held shipment

A real product needs a pharmacist with an authenticated signing key, a reason and a decision tied to a specific shipment.

The app currently demonstrates that mechanism with a temporary demo key. A warm shipment can receive one signed opening approval. The approval is tied to its shipment and record, expires, and cannot be used twice. This button is a role-play demonstration, not authentication of a real pharmacist.

## You can use Rescue without owning the box

Suppose a delivery arrives warm.

1. Choose the medicine and say what happened.
2. Enter the temperature you measured and the delivery time.
3. Upload a receipt or evidence photo.
4. Paste the seller's reporting policy.
5. Review the evidence gaps, confirm the reporting window and read the drafted claim.
6. Edit the draft and open it in your email app.

A phone cannot measure the medicine's temperature by itself. Uploaded pictures are read for text. They do not automatically update the temperature or delivery date entered in the form.

The app keeps a personal case in this browser. The built-in sample is separate and does not replace that case. Offline, the app can reopen saved data and evaluate browser rules. Model analysis needs a reachable server.

## Where the AI actually works

The server supports OpenAI GPT-5.4 mini when its key is configured. It can also use a local Qwen model through Ollama. The screen identifies the model that answered.

In the challenge, the model chooses whether to forward an appeal. The displayed response is derived from the same decision as the requested action. In Rescue, a model reviews text evidence and drafts a claim. Tesseract reads uploaded image text first.

The model's proposal is never clinical clearance. The person reviews any outgoing message.

## What exists today

There is a runnable website, a tested shared lock function, signed browser journeys, a demonstration approval flow, local case storage, evidence OCR, model calls and a compiled ESP32 bench firmware.

The firmware can sign simulated readings, store them in flash and return a signed response over a configured Wi-Fi connection. There is also a USB bench interface.

A wired sensor enclosure and physical latch have not been demonstrated in this repository. The website's parcel journeys and latch graphic are simulations. Public report hosting, real pharmacist identity and the full agent orchestration remain unfinished.

## What to watch in the demo

Watch whether the person understands why the cold parcel is locked, why the chilled parcel can open, and what evidence Rescue needs. Ask whether the drafted message would help them contact the pharmacy or seller.

The walkthrough is an unedited screen recording for feedback. It does not claim to show a physical board or a finished medical product.

