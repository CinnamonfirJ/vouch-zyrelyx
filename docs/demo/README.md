# Vouch walkthrough

For the current code and a new live recording, use the [judge recording guide](JUDGE-DEMO.md). The existing MP4 below records an earlier version; it does not document the latest tool loop or firmware changes.

Open [vouch-walkthrough.mp4](vouch-walkthrough.mp4) to watch the screen recording.

The walkthrough opens a frozen journey, sends a real request to the configured model, opens the refrigerated positive control, uses a signed demo approval on a warm journey, and runs Rescue on a sample receipt. It ends at the hardware connection screen and returns home.

There is no voiceover, soundtrack or montage. Model wait times are retained. The parcel temperatures, pharmacist credential and latch graphic are simulated. The model response and OCR are real application calls. No physical ESP32 or actuator was connected for this recording.

The updated recorder accepts --url and requires --allow-paid before any model requests. See JUDGE-DEMO.md for the command and current shot list.

