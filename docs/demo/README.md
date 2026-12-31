# Vouch walkthrough

Open [vouch-walkthrough.mp4](vouch-walkthrough.mp4) to watch the screen recording.

The walkthrough opens a frozen journey, sends a real request to the configured model, opens the refrigerated positive control, uses a signed demo approval on a warm journey, and runs Rescue on a sample receipt. It ends at the hardware connection screen and returns home.

There is no voiceover, soundtrack or montage. Model wait times are retained. The parcel temperatures, pharmacist credential and latch graphic are simulated. The model response and OCR are real application calls. No physical ESP32 or actuator was connected for this recording.

To reproduce, start the production website on localhost port 3210 and run tools/record-demo.py with Python Playwright and Chrome installed. Convert the resulting WebM to MP4 with FFmpeg if needed.

