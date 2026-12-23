"""Check local meal suggestions, reusable corrections and duplicate confirmation.
Run with Python Playwright and CHROME pointing to a Chromium binary.
Uses only the synthetic WebView bridge from FlowChecks.
"""
from datetime import datetime
from pathlib import Path
import os
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright
from FlowChecks import ASSETS, ORIGIN, BRIDGE, OATS


def run(override=None):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROME"),
                                     args=["--no-sandbox", "--disable-gpu"])
        p = browser.new_page(viewport={"width": 360, "height": 800}, is_mobile=True,
                             has_touch=True, timezone_id="America/Toronto", service_workers="block")
        p.set_default_timeout(3000)
        p.clock.set_fixed_time(datetime(2026, 12, 21, 12, 30, tzinfo=ZoneInfo("America/Toronto")))
        p.add_init_script(BRIDGE)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))

        def route(r):
            url = urlsplit(r.request.url)
            name = url.path.lstrip("/")
            if (r.request.url == ORIGIN + name and "/" not in name
                    and name.endswith((".html", ".css", ".js")) and r.request.method == "GET"
                    and (ASSETS / name).is_file()):
                if override and name in override:
                    r.fulfill(body=override[name], content_type="text/css" if name.endswith(".css") else "application/javascript")
                else:
                    r.fulfill(path=ASSETS / name)
            else:
                errors.append(r.request.url)
                r.abort()

        p.route("**/*", route)

        def click(action):
            p.locator(f'[data-act="{action}"]').first.click()

        def diary():
            return p.evaluate("JSON.parse(localStorage.diary || '{}')")

        def paste(text):
            click("paste")
            p.fill("#pasteText", text)
            click("parsePaste")
            click("applyPaste")

        def layout(name):
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), name
            if os.getenv("IDEA_SHOTS"):
                Path("check").mkdir(exist_ok=True)
                p.screenshot(path="check/learn-"+name+".png")

        try:
            p.goto(ORIGIN + "index.html")
            click("learnIdeas")
            expect(p.locator('[data-idea="0"]')).to_be_visible()
            p.locator('[data-idea-mode="mine"]').click()
            expect(p.locator("[data-idea]")).to_have_count(0)
            p.locator('[data-idea-mode="protein"]').click()
            layout("start")
            p.locator('[data-idea="0"]').click()
            assert not diary().get("meals")
            click("abandon")
            click("yes")
            print("Passed offline ideas, empty My foods and user review before saving.")

            paste(OATS + "\nServing size 200 g")
            assert not diary().get("corrections")
            click("learnRemember")
            click("learnKeep:0")
            assert not diary().get("corrections")
            click("learnConfirmKeep")
            correction, = diary()["corrections"]
            assert correction["carbs"] == 42 and correction["grams"] == 200, correction
            assert not ({"thumb", "id", "time", "date"} & correction.keys())
            assert not diary()["meals"]
            click("bookmark")
            click("commit")
            p.reload()
            click("learnIdeas")
            p.locator('[data-idea-mode="mine"]').click()
            expect(p.locator('[data-idea="0"]')).to_contain_text("Berry oatmeal")
            p.locator('[data-idea-mode="fit"]').click()
            layout("personal")
            click("back")
            print("Passed opt-in correction, offline persistence and personalised suggestions.")

            paste("Berry oatmeal\nServing size 100 g\nCalories 200\nProtein 8 g\nCarbs 27 g\nFat 7 g")
            click("learnCompare:0")
            layout("compare")
            click("learnScaled")
            click("commit")
            assert len(diary()["meals"]) == 2
            assert diary()["meals"][-1]["items"][0]["carbs"] == 21
            assert p.evaluate("widget.carbs") == 63
            print("Passed correction matched and scaled to the current portion.")

            paste(OATS + "\nServing size 200 g")
            p.fill("#mealname","Second name")
            p.fill("#clock","12:48")
            click("commit")
            expect(p.locator("#sheet")).to_contain_text("Possible duplicate")
            click("close")
            assert len(diary()["meals"]) == 2
            click("commit")
            click("yes")
            assert len(diary()["meals"]) == 3
            click("saved")
            p.locator('[data-act^="repeat:"]').first.click()
            expect(p.locator("#sheet")).to_contain_text("Possible duplicate")
            click("yes")
            assert len(diary()["meals"]) == 4
            click("undoRepeat")
            assert len(diary()["meals"]) == 3
            click("learnOpen:0")
            click("learnForget")
            click("yes")
            assert not diary()["corrections"]
            assert not errors, errors
            assert p.evaluate("Number(sessionStorage.unexpected || 0)") == 0
            print("Passed duplicate cancellation and override, Undo, removal, no network.")
        except Exception:
            print(errors, p.inner_text("body")[:1100])
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    run()
