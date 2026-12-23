"""Offline intake checks with simulated Android share, widget and speech callbacks.

Run CHROME=/path/to/chromium python3 -B tools/paste/IntakeChecks.py.
All food, speech and image inputs are synthetic. This exercises the WebView UI,
not Android permission dialogs, the system sharesheet or microphone hardware.
"""
from datetime import datetime
import json
import os
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright
from FlowChecks import ASSETS, ORIGIN, BRIDGE, OATS, YOGURT
from ScreenshotChecks import SCREENSHOT_BRIDGE, PREVIEW

INBOX = """
window.calls = {
  action: sessionStorage.launch || "home", supported: true,
  share: JSON.parse(sessionStorage.share || "{}"), consumed:0, dropped:0,
  images: [], start: [], stop: [], cancel: [], favourite: ""
};
delete sessionStorage.launch;
delete sessionStorage.share;
Object.assign(Android, {
  action: () => calls.action,
  consumeShare() {
    calls.consumed++;
    calls.action = "home";
    const inbox = calls.share;
    calls.share = {};
    return JSON.stringify(inbox);
  },
  discardShare() { calls.dropped++; calls.share={}; },
  sharedScreenshot(t) { calls.images.push(t); },
  favouriteId: () => calls.favourite,
  voiceAvailable: () => calls.supported,
  startVoice(t) { calls.start.push(t); },
  stopVoice(t) { calls.stop.push(t); },
  cancelVoice(t) { calls.cancel.push(t); }
});
"""
PROBE = 'Breakfast & <b id="share-probe">oats</b>'


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROME"),
                                     args=["--disable-gpu", "--no-sandbox"])
        p = browser.new_page(viewport={"width": 360, "height": 780}, is_mobile=True, has_touch=True,
                             timezone_id="America/Toronto", service_workers="block")
        p.set_default_timeout(3000)
        p.clock.set_fixed_time(datetime(2026, 12, 21, 12, 30, tzinfo=ZoneInfo("America/Toronto")))
        errors, unexpected = [], []
        p.on("pageerror", lambda err: errors.append(str(err)))
        p.add_init_script(BRIDGE + SCREENSHOT_BRIDGE + INBOX)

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

        def privacy():
            assert not errors, errors
            assert not unexpected, unexpected
            assert not p.locator("#share-probe").count(), "Untrusted text rendered as markup"
            assert p.evaluate("Number(sessionStorage.unexpected||0)+Number(sessionStorage.reads||0)") == 0
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert image["preview"] not in p.evaluate("localStorage.diary || ''")

        def launch(action, **opts):
            p.evaluate("opts=>{Object.assign(calls,opts);frEvent('intent','')}", dict(action=action, **opts))
            privacy()

        def event(kind, token, stage, **detail):
            p.evaluate("([k,e])=>frEvent(k,JSON.stringify(e))", [kind, dict(token=token, stage=stage, **detail)])
            privacy()

        def click(action):
            p.locator('[data-act="' + action + '"]').first.click()
            privacy()

        def diary():
            return p.evaluate("JSON.parse(localStorage.diary||'{}')")

        def meals():
            return diary().get("meals", [])

        def book():
            before = meals()
            click("applyPaste")
            expect(p.locator('[data-act="commit"]')).to_be_visible()
            assert before == meals(), "Meal was committed before Save meal"
            click("commit")
            assert len(meals()) == len(before) + 1

        try:
            p.goto(ORIGIN + "index.html")
            image = p.evaluate(PREVIEW, OATS)
            # Cold launch from another app. Treat data as inert even inside a food name.
            raw = json.dumps(dict(name=PROBE, kcal=210, carbs=32, fat=4, protein=11))
            p.evaluate("""s=>{sessionStorage.launch='share';
                          sessionStorage.share=JSON.stringify({kind:'text',text:s})}""", raw)
            p.reload()
            expect(p.locator("#paste_0_name")).to_have_value(PROBE)
            assert p.evaluate("calls.consumed") == 1 and not meals()
            privacy()
            book()
            assert meals()[0]["items"][0]["name"] == PROBE
            assert p.evaluate("widget.carbs") == 32
            p.reload()
            assert p.evaluate("calls.consumed") == 0 and len(meals()) == 1
            print("Passed cold text share, review before save, inert markup and single use.")

            # A widget opens the paste editor without making a clipboard read.
            launch("paste")
            expect(p.locator("#pasteText")).to_be_visible()
            p.fill("#pasteText", "Unfinished draft")
            launch("share", share={"kind": "image"})
            click("dropShare")
            expect(p.locator("#pasteText")).to_have_value("Unfinished draft")
            assert p.evaluate("calls.dropped===1 && calls.images.length===0")
            launch("share", share={"kind": "text", "text": YOGURT})
            click("takeShareNow")
            expect(p.locator("#paste_0_carbs")).to_have_value("11")
            assert len(meals()) == 1
            book()
            assert p.evaluate("widget.carbs") == 43
            print("Passed paste shortcut, warm share conflict cancellation and accepted replacement.")

            # Incoming images go to the local crop flow even with cloud estimates on.
            p.evaluate("""()=>{let db=JSON.parse(localStorage.diary);db.pref.online=true;
                           db.pref.autoNames=true;localStorage.diary=JSON.stringify(db)}""")
            p.reload()
            launch("share", share={"kind": "image", "text": PROBE})
            token, = p.evaluate("calls.images")
            assert not p.evaluate("shots.picked")
            event("screenshot", token, "preview", **image)
            expect(p.locator("#shotFrame")).to_be_visible()
            assert not p.evaluate("shots.reads")
            click("readScreenshot")
            assert p.evaluate("shots.reads") == [[token, 0, 0, 1, 1]]
            event("screenshot", token, "result", text=OATS, confidence=88)
            assert len(meals()) == 2
            book()
            assert token in p.evaluate("shots.cleared")
            assert p.evaluate("widget.carbs") == 85
            assert not meals()[-1].get("thumb")
            launch("screenshot")
            picked, = p.evaluate("shots.picked")
            assert p.evaluate("calls.images") == [token]
            event("screenshot", picked, "cancel")
            launch("share", share={"kind": "error", "message": PROBE})
            assert len(meals()) == 3
            print("Passed isolated image share, crop consent, screenshot shortcut and rejected share.")

            # Opening voice deliberately never activates the microphone.
            launch("voice")
            assert not p.evaluate("calls.start")
            click("speak")
            first, = p.evaluate("calls.start")
            event("voice", first, "error", message=PROBE)
            expect(p.locator("#voiceStatus")).to_have_text(PROBE)
            click("speak")
            second = p.evaluate("calls.start.at(-1)")
            assert second != first
            event("voice", second, "listening")
            event("voice", first, "result", text=PROBE)
            expect(p.locator("#spoken")).to_have_value("")
            click("speak")
            assert p.evaluate("calls.stop") == [second]
            event("voice", second, "processing")
            event("voice", second, "result", text="two eggs and one banana")
            expect(p.locator("#spoken")).to_have_value("two eggs and one banana")
            click("voiceReview")
            expect(p.locator('[data-act="commit"]')).to_be_visible()
            assert len(meals()) == 3
            click("commit")
            assert len(meals()) == 4
            assert len(meals()[-1]["items"]) == 2
            print("Passed explicit microphone start, error, stale result, stop and multi-food voice draft.")

            launch("voice")
            click("speak")
            cancel = p.evaluate("calls.start.at(-1)")
            p.evaluate("frEvent('back','')")
            assert cancel in p.evaluate("calls.cancel")
            event("voice", cancel, "result", text=PROBE)
            launch("voice", supported=False)
            expect(p.locator('[data-act="speak"]')).to_be_disabled()
            p.fill("#spoken", "one apple")
            click("voiceReview")
            expect(p.locator('[data-act="commit"]')).to_be_visible()
            assert len(meals()) == 4 and p.evaluate("calls.start.length") == 3
            click("commit")
            assert len(meals()) == 5
            print("Passed voice cancellation and typed fallback without a microphone request.")

            # Water stays separate from calorie and macro totals.
            before = p.evaluate("widget.kcal")
            launch("water")
            assert not diary().get("drinks")
            click("waterSize:500")
            assert [x["ml"] for x in diary()["drinks"]] == [500]
            assert p.evaluate("widget.kcal") == before
            p.locator('[data-act^="waterQuick:"]').first.click()
            assert [x["ml"] for x in diary()["drinks"]] == [500, 250]
            launch("water")
            p.fill("#waterAmount", "-20")
            click("waterAdd")
            assert len(diary()["drinks"]) == 2
            p.fill("#waterAmount", "350")
            click("waterAdd")
            assert [x["ml"] for x in diary()["drinks"]] == [500, 250, 350]
            launch("water")
            click("waterRemove:" + diary()["drinks"][0]["id"])
            assert [x["ml"] for x in diary()["drinks"]] == [250, 350]
            p.fill("#drinkGoal", "2400")
            click("waterGoal")
            p.reload()
            assert diary()["drinkGoal"] == 2400
            assert p.evaluate("widget.kcal") == before and len(meals()) == 5
            print("Passed water shortcut, add, validation, removal, goal persistence and unchanged calories.")

            p.evaluate("""name=>{let db=JSON.parse(localStorage.diary);
                db.saved.push({name,id:'fav17',items:[{name,kcal:225,protein:8,carbs:30,fat:8}]});
                localStorage.diary=JSON.stringify(db)}""", PROBE)
            p.reload()
            launch("quickFav", favourite="fav17")
            expect(p.locator('[data-act="commit"]')).to_be_visible()
            expect(p.locator("#mealname")).to_have_value(PROBE)
            assert len(meals()) == 5
            click("commit")
            assert len(meals()) == 6 and p.evaluate("widget.kcal") == before + 225
            launch("quickFav", favourite="deleted")
            assert len(meals()) == 6
            expect(p.locator('[data-act="commit"]')).not_to_be_visible()
            privacy()
            print("Passed pinned favourite review, missing favourite fallback and no external requests.")
        except Exception:
            print(p.inner_text("body")[:1200], errors, unexpected)
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    run()
