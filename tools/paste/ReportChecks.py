"""Use Playwright to check the actual report UI against a local synthetic diary.

Run with CHROME set to Chromium if needed, e.g.
CHROME=/tmp/chromium python3 -B tools/paste/ReportChecks.py
Set REPORT_PREVIEWS=1 to capture representative report layouts under check/.
"""
from datetime import datetime
import os
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright
from FlowChecks import ASSETS, BRIDGE, ORIGIN


def food(name, carbs, **kw):
    return dict(name=name, kcal=180, protein=14, carbs=carbs, fat=8, **kw)


def meal(index, day, items):
    return dict(id=f"test{index}", date=f"2026-12-{day}", time="12:00", name=f"Meal {index}", items=items)


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROME"),
                                     args=["--disable-gpu", "--no-sandbox"])
        p = browser.new_page(viewport={"width": 360, "height": 780}, is_mobile=True,
                             has_touch=True, timezone_id="America/Toronto", service_workers="block")
        p.clock.set_fixed_time(datetime(2026, 12, 21, 13, tzinfo=ZoneInfo("America/Toronto")))
        p.set_default_timeout(3000)
        p.add_init_script(BRIDGE)
        errors = []
        p.on("pageerror", lambda err: errors.append(str(err)))

        def route(r):
            name = urlsplit(r.request.url).path.lstrip("/")
            if (r.request.url == ORIGIN + name and "/" not in name
                    and name.endswith((".html", ".css", ".js")) and r.request.method == "GET"
                    and (ASSETS / name).is_file()):
                r.fulfill(path=ASSETS / name)
            else:
                errors.append(r.request.url)
                r.abort()

        p.route("**/*", route)

        def action(name):
            # Nutrients appear on the dashboard as well as in the dialog.
            root = "#sheet" if p.locator("#sheet").is_visible() else "body"
            return p.locator(f'{root} [data-act="{name}"]').first

        def click(name):
            action(name).click()

        def average(value):
            expect(p.locator("#rpAvg")).to_have_text(value)

        def layout(name):
            assert p.evaluate("document.querySelector('.panel').scrollWidth <= document.querySelector('.panel').clientWidth")
            if os.getenv("REPORT_PREVIEWS") == "1":
                Path("check").mkdir(exist_ok=True)
                p.screenshot(path=f"check/report-{name}.png")

        def diary():
            return p.evaluate("JSON.parse(localStorage.diary)")

        def safety():
            assert not errors, errors
            assert not p.locator("#badgeprobe").count(), "A source or name became live HTML"
            assert p.evaluate("Number(sessionStorage.unexpected||0)+Number(sessionStorage.reads||0)") == 0

        try:
            p.goto(ORIGIN + "index.html")
            click("history")
            click("reportWeek")
            assert "No foods" in p.inner_text("#sheet")
            average("—")
            expect(p.locator(".rpDay")).to_have_count(7)
            expect(p.locator(".rpMark")).to_have_count(0)
            click("close")
            meals = [
                meal(1, 21, [food("Almonds", 5.9, fibre=10.9, source="UK CoFID 2021 · 14-897"),
                             food("Toast", 10, fibre=2)]),
                meal(2, 20, [food("Rice", 40, fibre=3, estimated=True),
                             food("Sauce", None, fibre=1, source="Nutrition label")]),
                meal(3, 19, [food("Bread", 30, source="My correction · UK CoFID")]),
                meal(4, 15, [food("Curry", 120, fibre=4, estimated=True)]),
                meal(5, 18, [food("Oatmeal", 35, fibre=5, carbsExcludeFibre=True)])
            ]
            p.evaluate("""meals => {localStorage.diary=JSON.stringify({
                format:'FoodRings1',meals,custom:[],saved:[],recent:[],products:{},
                pref:{theme:'dark'},goals:widget.goals,completeDays:['2026-12-19']
            })}""", meals)
            p.reload()
            click("reportMetric:carbs")
            expect(p.locator("#sheet .huge")).to_have_text("15.9 g")
            click("reportDetails")
            expect(action("reportMetric:netCarbs")).to_contain_text("13.9 g")
            layout("nutrients")
            click("reportMetric:netCarbs")
            expect(p.locator("#sheet .huge")).to_have_text("13.9 g")
            expect(action("reportEdit:0")).to_contain_text("5.9 g")
            expect(action("reportEdit:1")).to_contain_text("8 g")
            layout("net")
            click("close")
            print("Passed empty days, dashboard breakdown and mixed-source net carbs.")

            click("history")
            click("reportWeek")
            click("reportWeekMetric:carbs")
            # 15.9, 30, 120 and 35 are fully known. Unknown and partial days
            # do not contribute zero and do not inflate the denominator.
            average("50.2 g")
            expect(p.locator(".rpPartial")).to_have_count(1)
            layout("dark")
            click("reportOnly")
            average("30 g")
            click("reportComplete:2026-12-21")
            average("23 g")
            assert diary()["completeDays"] == ["2026-12-19", "2026-12-21"]
            click("reportComplete:2026-12-21")
            average("30 g")
            click("reportComplete:2026-12-21")
            click("reportDay:2026-12-20")
            click("reportComplete:2026-12-20")
            average("23 g")
            p.evaluate("document.body.classList.add('light')")
            layout("light")
            p.set_viewport_size({"width": 320, "height": 695})
            layout("narrow")
            click("reportDayDetail:carbs")
            expect(p.locator("#sheet .huge")).to_have_text("≥40 g")
            expect(action("reportEdit:1")).to_contain_text("Add value")
            expect(action("reportEdit:1").locator(".rpBadge")).to_have_text("Missing carbs")
            expect(action("reportEdit:0").locator(".rpBadge")).to_have_text("Estimate")
            layout("breakdown")
            print("Passed day selection, partial exclusions, completion filter, reopening and both themes.")

            click("reportEdit:1")
            expect(p.locator("#foodname")).to_have_value("Sauce")
            p.fill("#f_carbs", "10")
            click("usemanual")
            assert diary()["meals"][1]["items"][1]["carbs"] is None
            click("commit")
            saved = [m for m in diary()["meals"] if m["id"] == "test2"]
            assert len(saved) == 1 and saved[0]["items"][1]["carbs"] == 10
            assert p.evaluate("widget.carbs") == 15.9, "Editing yesterday must not change today's widget"
            click("reportWeek")
            average("32 g")
            click("close")
            p.reload()
            assert "2026-12-20" in diary()["completeDays"]
            click("reportWeek")
            p.select_option("#rpChoose", "netCarbs")
            for day, value in (("18", "35 g"), ("19", "30 g")):
                click(f"reportDay:2026-12-{day}")
                expect(action("reportDayDetail:netCarbs")).to_contain_text(value)
            click("close")
            print("Passed editing a missing amount, correct widget day, persisted completion and fibre flags.")

            click("meal:test1")
            click("nutrients")
            click("reportMetric:carbs")
            assert "Almonds" in p.inner_text("#sheet") and "Sauce" not in p.inner_text("#sheet")
            click("reportEdit:1")
            expect(p.locator("#foodname")).to_have_value("Toast")
            click("close")
            p.reload()
            p.evaluate("""() => {
                const d=JSON.parse(localStorage.diary);
                const food=d.meals.find(m=>m.id==='test4').items[0];
                food.name='Curry & <b id=badgeprobe>rice</b>';
                food.source='Example <b id=badgeprobe>estimate</b>';
                localStorage.diary=JSON.stringify(d);
            }""")
            p.reload()
            click("history")
            click("hist:2026-12-15")
            click("meal:test4")
            expect(p.locator("#page .rpBadge").first).to_have_text("Check values")
            safety()
            click("nutrients")
            click("reportMetric:carbs")
            expect(action("reportEdit:0").locator(".rpBadge")).to_have_text("Check values")
            expect(action("reportEdit:0")).to_contain_text("<b id=badgeprobe>rice</b>")
            safety()
            print("Passed meal-specific correction, implausible values badge and escaped food text.")
        except Exception:
            print(errors, p.inner_text("body")[-1800:])
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    run()
