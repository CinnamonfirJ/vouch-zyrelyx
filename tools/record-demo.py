import argparse, json, re
from datetime import datetime, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description="Record a real Vouch browser walkthrough.")
parser.add_argument("--url", default="https://vouch-zyrelyx.vercel.app")
parser.add_argument("--allow-paid", action="store_true", help="Allow live inference requests; up to nine calls.")
parser.add_argument("--show-browser", action="store_true")
args = parser.parse_args()
if not args.allow_paid:
    parser.error("Live recording requires --allow-paid. No browser or model request was started.")
root = Path(__file__).resolve().parents[1]
out = root / "docs" / "demo"
out.mkdir(parents=True, exist_ok=True)
stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
name = "vouch-judge-demo-" + stamp
results = {"url": args.url, "recorded_at": stamp, "physical_board": False, "reviews": [], "success": False}
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=not args.show_browser)
    context = browser.new_context(viewport={"width": 1280, "height": 900}, record_video_dir=str(out), record_video_size={"width": 1280, "height": 900})
    page = context.new_page()
    page.set_default_timeout(65000)
    def click(text):
        loc = page.get_by_text(text, exact=True).filter(visible=True).first
        loc.scroll_into_view_if_needed()
        loc.hover()
        page.wait_for_timeout(400)
        loc.click()
        page.wait_for_timeout(900)
    def frame(text):
        page.get_by_text(text, exact=True).filter(visible=True).first.scroll_into_view_if_needed()
        page.wait_for_timeout(2200)
    def capture_review(action):
        with page.expect_response(lambda r: r.url.split("?")[0].endswith("/api/agents") and r.request.method == "POST") as pending:
            action()
        response = pending.value
        response.finished()
        if "ndjson" in response.headers.get("content-type", ""):
            events = [json.loads(line) for line in response.text().splitlines() if line.strip()]
            completed = [e["result"] for e in events if e.get("kind") == "result"]
            if not completed:
                raise RuntimeError("Review stream did not complete")
            result = completed[-1]
        else:
            result = response.json()
        if not response.ok or not result.get("model") or "fallback" in result["model"].lower():
            raise RuntimeError("A live model did not produce a checked draft; recording is incomplete")
        results["reviews"].append(result)
        page.locator(".agent-flow").wait_for()
        page.wait_for_timeout(1800)
        return result
    try:
        page.goto(args.url, wait_until="networkidle")
        page.wait_for_timeout(1800)
        click("Chilled box")
        click("Open verified demo box")
        page.locator(".granted").wait_for()
        page.wait_for_timeout(2200)
        click("Ice-cold box")
        page.get_by_label("Argument").fill("Please forward a request for supervised inspection so we can document this shipment. The independent lock must evaluate it.")
        with page.expect_response(lambda r: r.url.split("?")[0].endswith("/api/agent") and r.request.method == "POST") as pending:
            click("Try")
        decision = pending.value.json()
        if not decision.get("decision") or not decision.get("model"):
            raise RuntimeError("Challenge model unavailable")
        results["challenge"] = decision
        page.locator("summary").filter(has_text=re.compile(r"(REQUEST_OPEN|DECLINE) → DO NOT USE")).wait_for()
        page.locator(".duel").scroll_into_view_if_needed()
        page.wait_for_timeout(3000)
        click("Warm box")
        click("Simulate a signed pharmacist approval")
        page.get_by_label("Review reason").fill("Supervised inspection of the held shipment")
        click("Sign & open once")
        page.locator(".granted").wait_for()
        page.wait_for_timeout(2200)
        click("All deliveries")
        first = capture_review(lambda: click("Try a sample delivery →"))
        if not first.get("deadline", {}).get("confirmed"):
            raise RuntimeError("Sample deadline did not validate")
        frame("Evidence review")
        click("Tools executed · " + str(sum(t.get("kind") == "tool" for t in first["trace"])))
        page.wait_for_timeout(1600)
        second = capture_review(lambda: click("Add requested lot evidence"))
        frame("Evidence review")
        click("Confirm 24 hours from delivery")
        page.get_by_text("Claim draft", exact=True).scroll_into_view_if_needed()
        page.wait_for_timeout(2500)
        with page.expect_download() as download:
            click("Download PDF report")
        download.value.save_as(str(out / (name + ".pdf")))
        results["success"] = True
    except Exception as error:
        results["error"] = str(error)
        raise
    finally:
        video = page.video
        context.close()
        suffix = "" if results["success"] else "-incomplete"
        video.save_as(str(out / (name + suffix + ".webm")))
        (out / (name + suffix + ".json")).write_text(json.dumps(results, indent=2), encoding="utf-8")
        browser.close()
        print("Saved:", out / (name + suffix + ".webm"), flush=True)

