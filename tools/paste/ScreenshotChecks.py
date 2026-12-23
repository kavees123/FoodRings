"""Offline Playwright checks for screenshot import, using a synthetic Android bridge.

Run with CHROME set to Chromium if needed, e.g.
CHROME=/tmp/chromium python3 -B tools/paste/ScreenshotChecks.py

Set SCREENSHOT_PREVIEWS=1 to capture mobile previews under check/.
The image and OCR results are fixtures. No device, clipboard or network is used.
"""
from datetime import datetime
import os
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright
from FlowChecks import ASSETS, ORIGIN, BRIDGE, OATS, YOGURT, BERRIES, THUMB


SCREENSHOT_BRIDGE = """
window.shots = {picked:[], reads:[], cleared:[], writes:[]};
const saveDiary = Android.save;
Object.assign(Android, {
  pickScreenshot(token) { shots.picked.push(token); return true; },
  readScreenshot(...args) { shots.reads.push(args); return true; },
  clearScreenshot(token) { shots.cleared.push(token); },
  save(diary, summary) {
    shots.writes.push([diary,summary]);
    return saveDiary.call(this, diary, summary);
  }
});
"""

# Keep this different from the existing meal photo thumbnail. The preview has
# real image dimensions so pointer drags can be checked in normalized units.
PREVIEW = """text => {
  const c = document.createElement('canvas');
  c.width = 360; c.height = 560;
  const g = c.getContext('2d');
  g.fillStyle = 'white'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'black'; g.font = '20px sans-serif';
  text.split('\\n').forEach((line,i)=>g.fillText(line,68,136+i*38));
  return {width:c.width,height:c.height,preview:c.toDataURL('image/jpeg').split(',')[1]};
}"""


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROME"),
                                     args=["--disable-gpu", "--no-sandbox"])
        p = browser.new_page(viewport={"width": 360, "height": 780}, is_mobile=True,
                             has_touch=True, timezone_id="America/Toronto", service_workers="block")
        p.set_default_timeout(3000)
        p.clock.set_fixed_time(datetime(2026, 12, 21, 12, 30, tzinfo=ZoneInfo("America/Toronto")))
        errors, unexpected = [], []
        p.on("pageerror", lambda error: errors.append(str(error)))
        p.add_init_script(BRIDGE + SCREENSHOT_BRIDGE)

        def route(r):
            name = urlsplit(r.request.url).path.lstrip("/")
            if (r.request.url == ORIGIN + name and "/" not in name
                    and name.endswith((".html", ".css", ".js")) and r.request.method == "GET"
                    and (ASSETS / name).is_file()):
                r.fulfill(path=ASSETS / name)
            else:
                unexpected.append(r.request.url)
                r.abort()

        p.route("**/*", route)

        def button(action):
            return p.locator(f'[data-act="{action}"]').first

        def click(action):
            button(action).click()

        def snap(name):
            if os.getenv("SCREENSHOT_PREVIEWS") == "1":
                out = Path("check")
                out.mkdir(exist_ok=True)
                p.screenshot(path=str(out / f"screenshot-{name}.png"))

        def diary():
            return p.evaluate("JSON.parse(localStorage.diary || '{}').meals || []")

        def event(token, stage, **data):
            p.evaluate("o=>frEvent('screenshot',JSON.stringify(o))", dict(token=token, stage=stage, **data))

        def privacy():
            assert not errors, errors
            assert not unexpected, unexpected
            assert p.evaluate("Number(sessionStorage.unexpected || 0)") == 0
            assert p.evaluate("Number(sessionStorage.reads || 0)") == 0
            stored = p.evaluate("JSON.stringify([localStorage, sessionStorage, shots.writes, widget])")
            assert image["preview"] not in stored, "Screenshot was persisted"
            assert "data:image/" not in stored
            for pair in p.evaluate("shots.writes"):
                for raw in pair:
                    for fixture in [OATS, YOGURT, BERRIES]:
                        assert fixture.replace("\n", "\\n") not in raw, "Raw OCR text persisted"

        def pick():
            before = p.evaluate("shots.picked")
            click("screenshot")
            picks = p.evaluate("shots.picked")
            assert picks[:-1] == before and len(picks) == len(before)+1, picks
            token = picks[-1]
            assert type(token) is int and token not in before, picks
            return token

        def preview(token):
            before = p.evaluate("shots.reads")
            event(token, "preview", **image)
            expect(button("readScreenshot")).to_be_visible()
            expect(p.locator("#shotFrame")).to_be_visible()
            p.wait_for_function("document.querySelector('#shotFrame img')?.naturalWidth > 0")
            expect(p.locator("#shotFrame .shotHandle")).to_have_count(8)
            assert p.evaluate("shots.reads") == before, "OCR started before consent"
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
            privacy()

        def read(token, crop=False):
            before = p.evaluate("shots.reads.length")
            if crop:
                frame = p.locator("#shotFrame")
                frame.scroll_into_view_if_needed()
                box = frame.bounding_box()
                handle = frame.locator('[data-edge="nw"]').bounding_box()
                x, y = handle["x"] + handle["width"]/2, handle["y"] + handle["height"]/2
                p.mouse.move(x, y)
                p.mouse.down()
                p.mouse.move(x + box["width"]*.14, y + box["height"]*.18, steps=8)
                p.mouse.up()
                snap("cropped")
            click("readScreenshot")
            calls = p.evaluate("shots.reads")
            assert len(calls) == before + 1, calls
            sent, left, top, right, bottom = calls[-1]
            assert sent == token and right == bottom == 1, calls
            if crop:
                assert abs(left-.14) < .04 and abs(top-.18) < .04, calls
            else:
                assert left == top == 0, calls

        def finish(token, text):
            before = diary()
            event(token, "result", text=text, confidence=90)
            expect(p.locator("#shotFrame")).to_have_count(0)
            assert diary() == before
            privacy()

        def save(amount, kcal, carbs):
            before = diary()
            expect(p.locator("#paste_0_carbs")).to_have_value(str(amount))
            assert "Check nutrition" in p.inner_text("body")
            token = p.evaluate("shots.picked.at(-1)")
            click("applyPaste")
            expect(button("commit")).to_be_visible()
            assert token in p.evaluate("shots.cleared"), "Native image not released after review"
            expect(p.locator(".shotReference")).to_have_count(0)
            assert diary() == before, "OCR changed diary before confirmation"
            click("commit")
            expect(p.locator("#page .hero .orbit .huge")).to_have_text(str(kcal))
            expect(p.locator("#page .macro").filter(has_text="Carbs").locator("strong")).to_have_text(f"{carbs} g")
            for payload in p.evaluate("[window.savedSummary,window.widget]"):
                assert payload["kcal"] == kcal and payload["carbs"] == carbs, payload
                assert not payload.get("partial", {}).get("carbs"), payload
            privacy()

        def today_after_cancel(token):
            expect(p.get_by_role("heading", name="Today", exact=True)).to_be_visible()
            assert token in p.evaluate("shots.cleared")
            assert not diary()
            privacy()

        try:
            p.goto(ORIGIN + "index.html")
            image = p.evaluate(PREVIEW, OATS)
            assert not p.evaluate("shots.picked")
            snap("home")
            old = pick()
            event(old, "cancel")
            today_after_cancel(old)
            event(old, "preview", **image)
            event(old, "result", text=YOGURT, confidence=90)
            today_after_cancel(old)
            back = pick()
            preview(back)
            p.evaluate("frEvent('back','')")
            today_after_cancel(back)
            assert not p.evaluate("shots.reads")
            print("Passed picker cancellation, late callbacks, Back and image release.")

            current = pick()
            preview(current)
            snap("full")
            read(current)
            event(back, "result", text=YOGURT, confidence=90)
            expect(button("applyPaste")).not_to_be_visible()
            finish(current, OATS)
            event(current, "result", text=YOGURT, confidence=90)
            snap("check")
            save(42, 310, 42)
            first, = diary()
            assert first["items"][0]["carbs"] == 42 and not first.get("thumb")
            print("Passed Today, full screenshot, stale and duplicate replies, review, save and widget.")

            p.locator('#nav [data-act="log"]').click()
            token = pick()
            event(token, "loading")
            preview(token)
            read(token, crop=True)
            finish(token, "Unclear nutrition label")
            expect(p.locator("#pasteText")).to_be_editable()
            expect(button("applyPaste")).not_to_be_visible()
            click("recrop")
            expect(p.locator("#shotStatus")).to_contain_text("%")
            p.click("#resetShot")
            expect(p.locator("#shotStatus")).to_have_text("Full screenshot")
            read(token)
            finish(token, "")
            expect(p.locator("#pasteError")).to_be_visible()
            p.fill("#pasteText", YOGURT)
            click("parsePaste")
            save(11, 420, 53)
            assert len(diary()) == 2 and all(not meal.get("thumb") for meal in diary())
            print("Passed +, manual crop, reset, unreadable OCR and typed correction without an image.")

            click("paste")
            p.fill("#pasteText", "Draft label")
            token = pick()
            event(token, "cancel")
            expect(p.locator("#pasteText")).to_have_value("Draft label")
            assert token in p.evaluate("shots.cleared")
            token = pick()
            event(token, "error", message="Cannot open that image")
            expect(p.locator("#pasteText")).to_have_value("Draft label")
            expect(p.locator("#pasteError")).to_have_text("Cannot open that image")
            assert token in p.evaluate("shots.cleared")
            p.evaluate("frEvent('back','')")
            assert len(diary()) == 2
            privacy()
            print("Passed Paste nutrition picker cancellation and error recovery without losing text.")

            # An ordinary image scan already in the diary has its own thumbnail.
            p.evaluate("scan=>{window.scan=scan;frEvent('scan','')}", {
                "kind": "meal", "id": "photo1", "thumb": THUMB,
                "items": [{"name": "Breakfast plate", "kcal": 170, "protein": 9, "fat": 4}]
            })
            p.fill("#mealname", "Saved photo")
            p.fill("#place", "Home")
            click("commit")
            original = diary()[-1]
            assert original["thumb"] == THUMB
            click("meal:" + original["id"])
            click("pasteMeal")
            expect(p.locator("#pasteText")).to_be_visible()
            token = pick()
            preview(token)
            read(token)
            finish(token, BERRIES)
            save(12, 470, 65)
            assert len(diary()) == 3
            corrected = diary()[-1]
            for key in ("id", "date", "time", "name", "restaurant", "thumb"):
                assert corrected[key] == original[key], key
            replacement, = corrected["items"]
            assert replacement["carbs"] == 12 and replacement["kcal"] == 50
            privacy()
            p.reload()
            assert diary()[-1] == corrected
            assert p.evaluate("widget.kcal === 470 && widget.carbs === 65")
            assert not p.evaluate("shots.picked.length || shots.reads.length")
            privacy()
            print("Passed photo meal correction, retained original thumbnail, no screenshot storage and reload.")
        except Exception:
            print(p.inner_text("body")[:1200], errors, unexpected)
            print(p.evaluate("({picked: shots.picked, reads: shots.reads, cleared: shots.cleared})"))
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    run()
