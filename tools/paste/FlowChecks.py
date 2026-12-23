"""Offline UI checks for pasting nutrition into FoodRings.

Run with Python Playwright and Chromium. Set CHROME to a local browser binary
if needed. Set PASTE_SCREENSHOTS=1 to capture the mobile layouts in check/.
All food, photo and clipboard data below are synthetic.
"""
from datetime import datetime
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright

ASSETS = Path(__file__).resolve().parents[2] / "app/src/main/assets"
ORIGIN = "https://foodrings.invalid/"
THUMB = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgMBApQspOMAAAAASUVORK5CYII="
OATS = """Berry oatmeal
Calories: 310
Protein: 13 g
Carbohydrates: 42 g
Fat: 10 g
Fibre: 5 g
Sugars: 8 g
Sodium: 115 mg"""
YOGURT = """Greek yogurt
Calories: 110
Protein: 12 g
Carbs: 11 g
Fat: 2 g"""
BERRIES = """Strawberries
Calories: 50
Protein: 1 g
Carbs: 12 g
Fat: 0 g"""
TOTAL = """Meal total
Calories: 160
Protein: 13 g
Carbs: 23 g
Fat: 2 g"""

BRIDGE = """
// Keep counters across reloads. Browser clipboard access is never required.
const count = name => { sessionStorage[name] = Number(sessionStorage[name] || 0) + 1; };
const deny = () => { count('unexpected'); return false; };
Object.defineProperty(navigator, 'clipboard', {value: {
  readText: async () => { deny(); return '' }, read: async () => { deny(); return [] }
}});
window.Android = {
  load: () => localStorage.diary || '', prepare: raw => raw,
  save(raw, summary) {
    localStorage.diary = raw;
    window.savedSummary = JSON.parse(summary);
    this.update(summary);
    return true;
  },
  update(summary) { window.widget = JSON.parse(summary); },
  clipboardText() { count('reads'); return window.fixture || ''; },
  lookupText: deny, searchWeb: deny, product: deny, retry: deny, pick: deny,
  action: () => 'home', configureId: () => -1, isDark: () => true,
  result: () => JSON.stringify(window.scan || {}), discard() { window.scan=null; },
  canReview: () => true, alertsEnabled: () => false, refreshWidgets: () => 1,
  status: () => '{}', ids: () => '[21]', config: () => '{}',
  exit() {}, ready() {}
};
"""


def run():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROME"),
                                             args=["--disable-gpu", "--no-sandbox"])
        p = browser.new_page(viewport={"width": 360, "height": 780}, is_mobile=True,
                             has_touch=True, timezone_id="America/Toronto", service_workers="block",
                             device_scale_factor=2 if os.getenv("PASTE_SCREENSHOTS") == "1" else 1)
        p.set_default_timeout(3000)
        p.clock.set_fixed_time(datetime(2026, 12, 21, 12, 30, tzinfo=ZoneInfo("America/Toronto")))
        errors, unexpected = [], []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.add_init_script(BRIDGE)

        def route(r):
            url = urlsplit(r.request.url)
            name = url.path.lstrip("/")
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

        def diary():
            return p.evaluate("JSON.parse(localStorage.diary || '{}').meals || []")

        def privacy():
            assert not errors, errors
            assert not unexpected, unexpected
            assert p.evaluate("Number(sessionStorage.unexpected || 0)") == 0
            assert p.evaluate("Number(sessionStorage.reads || 0)") == reads
            assert not p.locator("#pasteprobe").count(), "Pasted markup became a live HTML element"

        def layout(name):
            privacy()
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), name
            if os.getenv("PASTE_SCREENSHOTS") == "1":
                out = Path("check")
                out.mkdir(exist_ok=True)
                p.set_viewport_size({"width": 360, "height": 880})
                p.screenshot(path=str(out / f"paste-{name}.png"))
                p.set_viewport_size({"width": 360, "height": 780})

        def carbs(text):
            expect(p.locator("#page .macro").filter(has_text="Carbs").locator("strong")).to_have_text(text)

        def totals(kcal, grams, saved=True):
            carbs(f"{grams} g")
            for key in (["savedSummary", "widget"] if saved else ["widget"]):
                values = p.evaluate(f"window.{key}")
                assert values["kcal"] == kcal and values["carbs"] == grams, values
                assert not values.get("partial", {}).get("carbs"), values
            privacy()

        def reload(kcal, grams):
            p.reload()
            totals(kcal, grams, saved=False)
            p.evaluate("frEvent('resume','')")
            totals(kcal, grams, saved=False)

        def parse_text(text, clipboard=False):
            nonlocal reads
            before = diary()
            expect(p.locator("textarea#pasteText")).to_be_visible()
            privacy()
            if clipboard:
                p.evaluate("t => window.fixture=t", text)
                privacy()
                click("clipboard")
                reads += 1
            else:
                p.fill("#pasteText", text)
                if text == OATS:
                    layout("filled")
                privacy()
                click("parsePaste")
            privacy()
            expect(button("applyPaste")).to_be_visible()
            assert "Check nutrition" in p.inner_text("body")
            assert diary() == before, "Parsing saved or changed a meal"
            privacy()

        def apply():
            before = diary()
            click("applyPaste")
            expect(button("commit")).to_be_visible()
            assert diary() == before, "Review bypassed the Save meal step"
            privacy()

        reads = 0
        try:
            p.goto(ORIGIN + "index.html")
            privacy()
            click("paste")
            layout("entry")
            parse_text(OATS)
            expect(p.locator("#paste_0_carbs")).to_have_value("42")
            layout("check")
            apply()
            carbs("42 g")
            click("commit")
            totals(310, 42)
            first, = diary()
            food, = first["items"]
            for key, expected in dict(kcal=310, protein=13, carbs=42, fat=10, fibre=5,
                                      sugar=8, sodium=115).items():
                assert food[key] == expected, food
            assert OATS not in p.evaluate("localStorage.diary")
            reload(310, 42)
            layout("today")
            print("Passed Today's paste, no automatic clipboard read, review, diary and widget totals.")

            p.locator('#nav [data-act="log"]').click()
            click("paste")
            for bad in ("", "x" * 12001):
                p.evaluate("t => window.fixture=t", bad)
                click("clipboard")
                reads += 1
                expect(p.locator("#pasteError")).to_be_visible()
                expect(p.locator("#pasteText")).to_have_value("")
                assert diary() == [first]
                privacy()
            parse_text(YOGURT + "\n\n" + BERRIES, clipboard=True)
            expect(p.locator("#paste_0_carbs")).to_have_value("11")
            expect(p.locator("#paste_1_carbs")).to_have_value("12")
            layout("multi")
            apply()
            carbs("23 g")
            expect(p.locator('[data-act^="edit:"]')).to_have_count(2)
            click("commit")
            totals(470, 65)
            assert len(diary()) == 2
            assert [f["carbs"] for f in diary()[1]["items"]] == [11, 12]
            reload(470, 65)
            print("Passed + entry, explicit clipboard read, two foods and cumulative totals.")

            # Simulate a saved meal photo with a missing carb value. Correct it
            # from Adjust portion without changing the photo, date or meal ID.
            p.evaluate("localStorage.removeItem('diary')")
            p.reload()
            p.evaluate("scan=>{window.scan=scan;frEvent('scan','')}", {
                "kind": "meal", "id": "photo1", "thumb": THUMB,
                "items": [{"name": "Breakfast bowl", "kcal": 270, "protein": 12, "fat": 8}]
            })
            p.fill("#mealname", "Breakfast photo")
            p.fill("#place", "Kitchen")
            click("commit")
            original, = diary()
            p.reload()
            carbs("—")
            assert p.evaluate("window.widget.carbs") is None
            click("meal:" + original["id"])
            click("edit:0")
            click("pasteReplace")
            parse_text(OATS.replace("42 g", "40 g"))
            expect(p.locator("#paste_0_carbs")).to_have_value("40")
            p.fill("#paste_0_carbs", "42")
            apply()
            carbs("42 g")
            expect(p.locator('[data-act^="edit:"]')).to_have_count(1)
            click("commit")
            totals(310, 42)
            corrected, = diary()
            for key in ("id", "name", "restaurant", "date", "time", "thumb"):
                assert corrected[key] == original[key], (key, corrected)
            assert corrected["thumb"] == THUMB and corrected["items"][0]["carbs"] == 42
            reload(310, 42)
            click("meal:" + original["id"])
            click("edit:0")
            click("mult:0.5")
            click("include")
            carbs("21 g")
            click("commit")
            totals(155, 21)
            reload(155, 21)
            assert len(diary()) == 1 and diary()[0]["thumb"] == THUMB
            print("Passed missing carbs corrected on saved photo, no duplicate food, half portion and reload.")

            click("meal:" + original["id"])
            click("pasteMeal")
            parse_text("\n\n".join([YOGURT, BERRIES, TOTAL]))
            foods = p.locator("[data-pick]:checked")
            expect(foods).to_have_count(2)
            expect(p.locator("#paste_2_pick")).not_to_be_checked()
            p.check("#paste_2_pick")
            expect(foods).to_have_count(1)
            expect(p.locator("#paste_2_pick")).to_be_checked()
            p.check("#paste_0_pick")
            expect(p.locator("#paste_2_pick")).not_to_be_checked()
            p.check("#paste_1_pick")
            apply()
            carbs("23 g")
            click("commit")
            totals(160, 23)
            whole, = diary()
            assert whole["thumb"] == THUMB and len(whole["items"]) == 2
            reload(160, 23)
            print("Passed empty and oversized clipboard, full photo meal correction and no double counting.")

            click("paste")
            p.fill("#pasteText", "No nutrition numbers here")
            if button("parsePaste").is_enabled():
                click("parsePaste")
            assert not button("applyPaste").is_visible()
            assert len(diary()) == 1
            privacy()
            # A harmless tag and quotes expose failure to escape either HTML
            # content or attribute values, independently of the browser CSP.
            label = 'Yogurt "fresh" & <b id=pasteprobe>fruit</b>'
            sample = json.dumps(dict(name=label, kcal=110, protein=12, carbs=11, fat=2))
            parse_text(sample)
            expect(p.locator("#paste_0_name")).to_have_value(label)
            apply()
            click("commit")
            assert diary()[-1]["items"][0]["name"] == label
            totals(270, 34)
            reload(270, 34)
            print("Passed invalid input, escaped text, no external requests and no implicit clipboard reads.")

            click("paste")
            parse_text("Plain yogurt\nNutrient\tPer 100 g\tPer serving (200 g)\n"
                       "Calories\t70\t140\nCarbs\t6 g\t12 g\nProtein\t8 g\t16 g")
            expect(p.locator('[data-pick][type="radio"]')).to_have_count(2)
            expect(p.locator("[data-pick]:checked")).to_have_count(0)
            p.check("#paste_1_pick")
            expect(p.locator("#paste_1_amount")).to_have_value("200")
            p.fill("#paste_1_amount", "100")
            expect(p.locator("#paste_1_times")).to_have_value("0.5")
            apply()
            carbs("6 g")
            click("commit")
            totals(340, 40)
            expect(p.locator("#page .hero .orbit .huge")).to_have_text("340")
            yogurt, = diary()[-1]["items"]
            assert (yogurt["grams"], yogurt["kcal"], yogurt["carbs"]) == (100, 70, 6)
            print("Passed serving column selection and scaling 200 g to 100 g in Today and widget.")

            before = diary()
            click("paste")
            parse_text("Breakfast\nCalories: 210\nCarbs: 129 g")
            expect(p.locator("#paste_0_issue")).to_be_visible()
            expect(p.locator("#paste_0_issue")).to_contain_text("carbs")
            click("applyPaste")
            expect(p.get_by_role("dialog", name="Check the nutrition")).to_be_visible()
            p.get_by_role("button", name="Cancel", exact=True).click()
            assert diary() == before
            expect(p.locator("#paste_0_carbs")).to_have_value("129")
            p.fill("#paste_0_carbs", "29")
            expect(p.locator("#paste_0_issue")).to_have_text("")
            apply()
            click("commit")
            totals(550, 69)
            assert len(diary()) == len(before) + 1 and diary()[-1]["items"][0]["carbs"] == 29
            reload(550, 69)
            print("Passed implausible carb warning, cancellation, correction and save.")
        except Exception:
            print(p.inner_text("body")[:1200], errors, unexpected)
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    run()
