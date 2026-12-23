"""Exercise the real diary UI and retention code with synthetic data, offline."""
import base64
import json
import os
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
APP = HERE.parents[1] / "app/src/main"
TZ = ZoneInfo("America/Toronto")
TODAY = date(2026, 11, 1)  # A 25-hour local day
THUMB = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgMBApQspOMAAAAASUVORK5CYII="


def day(age):
    return (TODAY - timedelta(days=age)).isoformat()


def food(name, calories):
    return {"name": name, "unit": "1 bowl", "grams": 200, "kcal": calories,
            "protein": 10, "carbs": 30, "fat": 4, "fibre": 3, "sodium": 85}


def meal(age, name, calories, uid, place=""):
    return {"id": uid, "name": name, "restaurant": place, "date": day(age),
            "time": "12:30", "warning": "Original scan", "thumb": THUMB,
            "items": [food(name, calories)]}


def legacy_diary():
    # Intentionally out of order. The duplicated meals have different portions.
    meals = [
        meal(0, "Toast", 80, "toast"),
        meal(6, "Miso broth", 120, "six"),
        meal(7, "Tandoori", 540, "seven", "Spice House"),
        meal(8, "Tandoori", 660, "eight", "Spice House"),
        meal(9, "Cottage cheese", 220, "nine"),
        meal(10, "Old lentils", 320, "ten"),
        meal(4, "Veggie wrap", 370, "wrap1", "Downtown"),
        meal(5, "Veggie wrap", 420, "wrap2", "Uptown"),
        meal(2, "Granola", 230, "granola1"),
        meal(3, "Granola", 245, "granola2"),
        meal(8, "Granola", 290, "granola3"),
        {**meal(7, "Lunch combo", 440, "combo"),
         "items": [food("White rice", 180), food("Chicken curry", 260)]},
    ]
    # Ensure a meal at the end of the window survives the old 12-item limit.
    meals += [meal(2, f"Example {n}", 100 + n, f"extra{n}") for n in range(6)]
    return {"format": "FoodRings1", "rev": "legacy123",
            "goals": {"kcal": 2150, "protein": 100, "carbs": 225, "fat": 70,
                      "fibre": 30, "sugar": 72, "sodium": 2300},
            "pref": {"theme": "dark", "online": True, "backup": True},
            "meals": meals, "saved": [meal(90, "Family oats", 330, "family")],
            "custom": [food("Homemade bread", 105)],
            "products": {"3017620422003": food("Hazelnut spread", 540)}}


@contextmanager
def native_runner():
    android_json = os.environ["ANDROID_JSON"]
    compiler = (["java", "-jar", os.environ["ECJ"], "-1.8"]
                if os.getenv("ECJ") else ["javac"])
    source = APP / "java/app/foodrings/local/JournalRetention.java"
    with TemporaryDirectory() as out:
        subprocess.run(compiler + ["-encoding", "UTF-8", "-proc:none", "-cp", android_json,
                                    "-d", out, source, HERE / "PrepareJournal.java"], check=True)
        with subprocess.Popen(
                ["java", "-cp", os.pathsep.join([out, android_json]),
                 "app.foodrings.local.PrepareJournal"],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as process:
            def prepare(day_string, raw):
                payload = base64.b64encode(raw.encode()).decode()
                process.stdin.write(f"{day_string} {payload}\n")
                process.stdin.flush()
                line = process.stdout.readline().strip()
                assert line, "The native test adapter exited unexpectedly"
                return line if line == "!" else base64.b64decode(line).decode()
            try:
                yield prepare
            finally:
                process.stdin.close()
                assert process.wait(timeout=5) == 0


# A controlled prompt is a synchronous transport for the Android bridge. A
# Playwright exposed function would return a Promise to synchronous app code.
BRIDGE = """
window.Android = {
  prepare(raw) {
    const d = new Date();
    const d2 = n => ('0'+n).slice(-2);
    return prompt(d.getFullYear()+'-'+d2(d.getMonth()+1)+'-'+d2(d.getDate()),raw);
  },
  load() {
    const cleaned = this.prepare(localStorage.diary);
    if (cleaned !== '!') localStorage.diary = cleaned;
    return cleaned;
  },
  save(raw, summary) {
    const cleaned = this.prepare(raw);
    if (cleaned === '!') return false;
    localStorage.diary = cleaned;
    this.update(summary);
    return true;
  },
  update(summary) { window.widget = JSON.parse(summary) },
  ready() {}, configureId: () => -1, action: () => 'home', isDark: () => true,
  result: () => '{}', discard() {}, status: () => '{}', exit() {}
};
"""


def check_migration(legacy, diary):
    assert {m["id"] for m in diary["meals"]} == {
        m["id"] for m in legacy["meals"] if m["date"] >= day(6)}
    assert all(m["thumb"] == THUMB for m in diary["meals"])
    recent = {m["name"]: m for m in diary["recent"]}
    assert "Old lentils" not in json.dumps(diary)
    assert recent["Cottage cheese"]["expires"] == day(-1)
    assert recent["Tandoori"]["expires"] == day(-3)
    assert recent["Tandoori"]["items"][0]["kcal"] == 540
    assert sum(m["name"] == "Tandoori" for m in diary["recent"]) == 1
    assert [m["name"] for m in diary["saved"]] == ["Family oats"]
    for item in diary["recent"] + diary["saved"]:
        assert not {"thumb", "date", "time", "warning"}.intersection(item)
        assert THUMB not in json.dumps(item)
    for key in ("goals", "products", "custom"):
        assert diary[key] == legacy[key]


def test_history():
    legacy = legacy_diary()
    raw = json.dumps(legacy)
    with native_runner() as prepare, sync_playwright() as w:
        cleaned = prepare(day(0), raw)
        check_migration(legacy, json.loads(cleaned))
        assert json.loads(prepare(day(0), cleaned)) == json.loads(cleaned)
        print("Passed migration, exact age cutoffs, deduplication and favourite cleanup.")
        browser = w.chromium.launch(executable_path=os.getenv("CHROME"), args=["--disable-gpu"])
        page = browser.new_page(viewport={"width": 360, "height": 780},
                                is_mobile=True, has_touch=True, timezone_id=TZ.key)
        page.set_default_timeout(4000)
        page.clock.set_fixed_time(datetime(2026, 11, 1, 23, 59, tzinfo=TZ))
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("dialog", lambda d: d.accept(prepare(d.message, d.default_value)))
        page.add_init_script("if(!localStorage.diary)localStorage.diary="
                             + json.dumps(raw) + ";\n" + BRIDGE)
        page.route("**/*", lambda r: r.fulfill(path=APP / "assets" / r.request.url.split("/")[-1]))
        page.goto("https://foodrings.invalid/index.html")

        def act(action):
            page.locator(f'[data-act="{action}"]').first.click()

        def rows(name):
            return page.locator('#recentList .repeatBody').filter(
                has=page.get_by_text(name, exact=True))

        def repeat(name):
            suffix = rows(name).get_attribute("data-act").split(":", 1)[1]
            act("repeat:" + suffix)

        def diary():
            return page.evaluate("JSON.parse(localStorage.diary)")

        def widget():
            return page.evaluate("window.widget.kcal")

        try:
            assert widget() == 80
            check_migration(legacy, diary())
            act("history")
            assert page.locator("#past").get_attribute("min") == day(6)
            assert page.locator("#past").get_attribute("max") == day(0)
            assert page.locator('[data-act^="hist:"]').count() == 7
            act("hist:" + day(6))
            expect(page.locator('[data-act="prev"]')).to_be_disabled()
            expect(page.locator('[data-act="meal:six"]')).to_be_visible()
            act("saved")
            expect(rows("Tandoori")).to_have_count(1)
            expect(rows("Granola")).to_have_count(1)
            expect(rows("Veggie wrap")).to_have_count(2)
            expect(rows("Cottage cheese")).to_have_count(1)
            expect(rows("Old lentils")).to_have_count(0)
            assert page.locator('#recentList [data-act^="recent:"]').count() > 12
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            initial = diary()
            repeat("Cottage cheese")
            assert widget() == 300
            created = diary()["meals"][-1]
            assert created["date"] == day(0) and created["name"] == "Cottage cheese"
            assert created["time"] == "23:59" and not created.get("thumb")
            assert created["items"][0]["protein"] == 10
            act("undoRepeat")
            assert widget() == 80 and diary()["meals"] == initial["meals"]
            expect(rows("Cottage cheese")).to_have_count(1)
            repeat("Granola")
            assert widget() == 310
            act("undoRepeat")
            assert widget() == 80
            print("Passed 7-day history, full recent list, latest portion, direct logging and Undo.")

            act("byFood")
            page.fill("#recentSearch", "CHICKEN")
            expect(rows("Chicken curry")).to_have_count(1)
            expect(rows("White rice")).to_have_count(0)
            repeat("Chicken curry")
            assert widget() == 340 and len(diary()["meals"][-1]["items"]) == 1
            act("undoRepeat")
            page.fill("#recentSearch", "spice")
            act("byMeal")
            expect(rows("Tandoori")).to_have_count(1)
            expect(rows("Granola")).to_have_count(0)
            rows("Tandoori").click()
            act("edit:0")
            act("mult:0.5")
            act("include")
            act("commit")
            # Mixed-serving fixture intentionally has implausible calories.
            # The Hybrid checker must wait for consent before it can log.
            expect(page.get_by_role("dialog", name="Check nutrition")).to_be_visible()
            assert widget() == 80
            act("yes")
            assert widget() == 350
            logged = diary()["meals"][-1]
            assert logged["restaurant"] == "Spice House" and logged["items"][0]["grams"] == 100
            assert logged["items"][0]["protein"] == 5 and not logged.get("thumb")
            act("saved")
            expect(rows("Tandoori")).to_have_count(1)
            act("fav:family")
            act("commit")
            assert widget() == 680 and not diary()["meals"][-1].get("thumb")
            print("Passed food and restaurant filters, portion scaling and old favourite reuse.")

            page.evaluate("raw => window.frEvent('restore',raw)", raw)
            act("close")
            assert widget() == 680
            page.evaluate("raw => window.frEvent('restore',raw)", raw)
            act("yes")
            assert widget() == 80
            check_migration(legacy, diary())
            assert diary()["pref"]["online"] is None
            page.reload()
            act("log")
            act("pickRecent")
            rows("Lunch combo").click()
            assert page.locator('[data-act^="edit:"]').count() == 2
            act("log")
            act("pickRecent")
            act("byFood")
            rows("Miso broth").click()
            assert page.locator('[data-act^="edit:"]').count() == 3
            act("commit")
            assert widget() == 640
            assert [f["name"] for f in diary()["meals"][-1]["items"]] == [
                "White rice", "Chicken curry", "Miso broth"]
            act("saved")
            expect(rows("Cottage cheese")).to_have_count(1)
            expect(rows("Old lentils")).to_have_count(0)
            page.clock.set_fixed_time(datetime(2026, 11, 2, 0, 1, tzinfo=TZ))
            expect(rows("Cottage cheese")).to_have_count(0, timeout=4600)
            assert widget() == 0
            expect(rows("Miso broth")).to_have_count(1)
            assert all(m["id"] != "six" for m in diary()["meals"])
            assert any(m["name"] == "Miso broth" for m in diary()["recent"])
            assert "Cottage cheese" not in json.dumps(diary())
            assert diary()["saved"][0]["name"] == "Family oats"
            page.evaluate("window.frEvent('resume','')")
            expect(rows("Cottage cheese")).to_have_count(0)
            print("Passed backup cancellation, restore filtering, mixed drafts, midnight and resume.")
            act("history")
            act("hist:" + day(5))
            act("meal:wrap2")
            expect(page.locator("#mealname")).to_have_value("Veggie wrap")
            page.clock.set_fixed_time(datetime(2026, 11, 3, 0, 1, tzinfo=TZ))
            expect(page.locator("#mealname")).to_have_count(0, timeout=4600)
            assert all(m["id"] != "wrap2" for m in diary()["meals"])
            assert not errors, errors
            print("Passed expiry while an old meal is open for editing.")
        except Exception:
            print(page.locator("body").inner_text()[:1100], errors)
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    test_history()
