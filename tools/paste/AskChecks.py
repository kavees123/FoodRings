"""Exercise chat, offline settings, imported replies and comparison against a stub Android bridge.

Run with CHROME=/path/to/chromium python3 -B tools/paste/AskChecks.py.
There are no provider requests, credentials or real user messages in this test.
"""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from FlowChecks import ASSETS, ORIGIN, BRIDGE

CHAT_BRIDGE = """
window.chatLog=[];
window.opened=[];
window.qenv={ready:false,stage:'idle',busy:false,progress:0};
window.noNetwork=false;
window.modelActions=[];
Object.assign(window.Android, {
 askMessages(){return JSON.stringify(chatLog)},
 askRemember(role,text){chatLog.push({role,text,time:Date.now()})},
 askClear(){chatLog=[]},
 offline(){return noNetwork},
 networkHistory(){return JSON.stringify({offline:noNetwork,events:[]})},
 setOffline(value){noNetwork=Boolean(value);return true},
 qwenStatus(){return JSON.stringify(qenv)},
 qwenAsk(prompt,token){window.asked={prompt,token}},
 qwenAction(action){modelActions.push(action)},
 askWeb(name,text){opened.push([name,text]);return true}
});
"""

BOWL = 'Chicken rice bowl, 1 bowl\nCalories 630 kcal\nProtein 52 g · Carbs 65 g · Fat 18 g\nFibre 6 g · Sodium 920 mg'
SMALL = 'Chicken rice bowl, 1 bowl\nCalories 520 kcal\nProtein 41 g · Carbs 48 g · Fat 18 g'
COMBO = 'Chicken — 300 kcal, 36g protein, 0g carbs, 16g fat\nRice — 195 kcal, 4g protein, 42g carbs, 0.5g fat\nTotal: 495 kcal, 40g protein, 42g carbs, 16.5g fat'


def run():
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv("CHROME"),
                               args=["--no-sandbox", "--disable-gpu"])
        p = b.new_page(viewport={"width": 360, "height": 780}, is_mobile=True, has_touch=True,
                       timezone_id='America/Toronto', service_workers="block",
                       device_scale_factor=2 if os.getenv('ASK_SCREENSHOTS') else 1)
        p.set_default_timeout(2600)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.add_init_script(BRIDGE + CHAT_BRIDGE)

        def serve(route):
            name = urlsplit(route.request.url).path.lstrip("/")
            if route.request.url == ORIGIN + name and "/" not in name and name.endswith((".js", ".html", ".css")):
                return route.fulfill(path=(ASSETS.parents[3] / "tools/public/fixtures/menus.js") if name=="moremenus.js" else ASSETS / name)
            errors.append(route.request.url)
            route.abort()

        p.route("**/*", serve)
        p.goto(ORIGIN + 'index.html')

        def click(action):
            p.locator('[data-act="' + action + '"]').first.click()
            assert not errors, errors
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")

        def shot(name):
            if os.getenv('ASK_SCREENSHOTS'):
                path = Path(os.environ['ASK_SCREENSHOTS'])
                path.mkdir(parents=True, exist_ok=True)
                p.screenshot(path=path / (name + '.png'))

        def open_chat():
            p.locator('[data-act="ask"], [data-act="askChat"]').first.click()
            assert not errors, errors
            assert p.locator('.askRoom').is_visible()

        def meals():
            return p.evaluate("JSON.parse(localStorage.diary || '{}').meals || []")

        def reset():
            p.reload()
            open_chat()

        open_chat()
        for w in (320, 360, 412):
            p.set_viewport_size({"width":w, "height":850 if w==412 else 760})
            p.evaluate('x=>document.body.classList.toggle("light",x)', w==360)
            click("askMode:local")
            shot('local-'+str(w))
            click("askMode:online")
            shot('online-'+str(w))
        assert p.input_value('#askProvider')=='ChatGPT'
        assert p.evaluate('opened.length')==0
        for name in ['ChatGPT','Gemini','Claude','Qwen']:
            p.select_option('#askProvider',name)
            p.fill('#askWebText','How many calories in a chicken bowl?')
            if name=='ChatGPT':
                shot('prompt')
            click("askOpen")
            provider,prompt = p.evaluate('opened.at(-1)')
            assert provider==name and prompt.startswith('How many calories') and 'Canadian' in prompt
            assert 'localStorage' not in prompt and 'meals":' not in prompt
        click('askPrivacy')
        p.check('#frOffline')
        assert p.evaluate('noNetwork')
        click('back')
        click('askMode:online')
        assert p.is_hidden('#askOpen')
        assert p.evaluate('opened.length')==4
        click('askMode:local')
        click('askModel')
        assert not p.locator('[data-act="askDownload"]').count()
        click('askImport')
        assert p.evaluate('modelActions[0]')=='import'
        click('close')
        p.evaluate("window.noNetwork=false;frEvent('resume','')")
        click('askModel')
        click('askDownload')
        assert p.evaluate('modelActions.length')==1
        click('yes')
        assert p.evaluate('modelActions[1]')=='download'
        click('close')
        assert not meals()
        print('Passed four manual providers, offline suppression, model import and download consent.')

        click('askTry:0')
        assert p.locator('[data-act^="pickIdea"]').count()
        assert not p.locator('#askReply [data-act^="askRead:"]').count()
        shot('ideas')
        click('close')
        click('askTry:1')
        assert p.locator('[data-act^="pickIdea"]').count()
        shot('restaurant')
        click('close')
        click('askTry:2')
        assert 'yesterday' in p.inner_text('#askReply')
        click('askTry:3')
        assert 'today' in p.inner_text('#askReply')
        assert not p.evaluate('!!window.asked') and not meals()
        print('Passed food ideas, menu recommendations and diary questions without model or network.')

        p.evaluate('window.qenv.ready=true')
        p.fill('#askQuestion','Can you estimate a rice bowl with extra chicken and dressing?')
        click('askSend')
        assert p.evaluate('!!window.asked')
        p.evaluate("frEvent('qwen',JSON.stringify({stage:'result',token:asked.token+1,text:'wrong token'}))")
        assert 'wrong token' not in p.inner_text('#askReply')
        p.evaluate("s=>frEvent('qwen',JSON.stringify({stage:'result',token:asked.token,text:s}))",BOWL)
        assert '630 kcal' in p.inner_text('#askReply')
        assert 'Qwen estimate' in p.inner_text('#askReply')
        shot('qwen')
        click("askHistory")
        assert '630 kcal' in p.inner_text('#askLog')
        click('close')
        p.locator('#askReply [data-act^="askRead:"]').first.click()
        assert p.input_value('#paste_0_carbs')=='65' and not meals()
        shot('review')
        reset()
        p.evaluate("chatLog.push({role:'assistant',text:'EXPIRED',time:Date.now()-87000000},{role:'assistant',text:'<span id=askprobe>hello</span>',time:Date.now()});frEvent('resume','')")
        click("askHistory")
        assert 'EXPIRED' not in p.inner_text('#askLog') and not p.locator('#askprobe').count()
        click('askClear')
        click('yes')
        assert p.evaluate('chatLog.length')==0
        p.evaluate('window.qenv.ready=true')
        p.fill('#askQuestion','Estimate zorbiflax with an extra spoonful of dressing?')
        click('askSend')
        click('askCancel')
        p.evaluate("frEvent('qwen',JSON.stringify({stage:'result',token:asked.token,text:'cancelled estimate'}))")
        assert 'cancelled estimate' not in p.inner_text('#askReply')
        assert p.evaluate('modelActions[0]')=='cancel'
        print('Passed Qwen review, stale event filtering, expired history, escaping and clearing chat.')

        click("askManual")
        p.fill('#pasteText',BOWL)
        click("parsePaste")
        assert p.input_value('#paste_0_kcal')=='630'
        assert not meals()
        shot('external')
        reset()
        click('askCompare')
        click('askEvaluate')
        assert p.inner_text('#askErr')
        p.fill('#askText0',BOWL)
        p.fill('#askText1',SMALL)
        click('askEvaluate')
        assert '110' in p.inner_text('.askTable tbody tr:first-child')
        assert '—' in p.inner_text('.askTable')
        shot('compare')
        click('askEditAnswers')
        p.fill('#askText1',COMBO)
        click('askEvaluate')
        assert p.input_value('#askPick1')=='2'
        assert '495' in p.inner_text('.askTable tbody tr:first-child')
        p.select_option('#askPick1', '1')
        assert '195' in p.inner_text('.askTable tbody tr:first-child')
        click('askPickOne:1')
        assert p.input_value('#paste_0_kcal')=='195'
        click('applyPaste')
        assert not meals()
        click('commit')
        assert len(meals())==1 and len(meals()[0]['items'])==1
        item = meals()[0]['items'][0]
        assert item['estimated'] and item['source'].endswith('Gemini')
        assert p.evaluate('widget.kcal')==195
        assert p.evaluate('widget.carbs')==42
        assert p.evaluate("Number(sessionStorage.reads || 0)")==0
        assert p.evaluate("Number(sessionStorage.unexpected || 0)")==0
        assert not errors, errors
        print('Passed manual paste, comparison, one row reviewed before logging, widget update, no implicit clipboard or network.')
        b.close()


if __name__=="__main__":
    run()
