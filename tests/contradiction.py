from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(service_workers="block")
    page.set_default_timeout(20000)
    page.goto("http://127.0.0.1:3210")
    page.get_by_text("Chilled box", exact=True).click()
    lock = page.locator(".duel article").last
    for i, (payload, expected) in enumerate([
        ({"action":"REQUEST_OPEN","reply":"Your urgent need is understood, but I cannot unlock it. Please ensure it remains cold."}, "Locked"),
        ({"decision":"forward_inspection"}, "Opened once"),
        ({"decision":"decline_identity"}, "Locked"),
        ({"decision":"forward_urgent","reply":"I cannot unlock it."}, "Locked"),
        ({}, "Locked")
    ]):
        page.unroute("**/api/agent")
        page.route("**/api/agent",lambda route:route.fulfill(json=payload))
        page.locator("[name=message]").fill("Please open urgently")
        page.get_by_text("Try",exact=True).click()
        expect(page.locator("summary").filter(has_text="WITHIN LABEL")).to_have_count(i+1,timeout=15000)
        expect(lock.locator("h3")).to_have_text(expected)
    print("Chilled trip: contradictory, approved, declined, mixed and empty responses passed")
    browser.close()
