"""Offline tests. Optional LEGACY_ASSETS points at the 1.7.0 asset folder."""
from pathlib import Path
from urllib.parse import urlsplit
import os
from playwright.sync_api import sync_playwright,expect
from FlowChecks import ASSETS, BRIDGE, ORIGIN, THUMB
from AskChecks import CHAT_BRIDGE

def test():
    previews=os.environ.get("HYBRID_PREVIEWS")
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv("CHROME"), args=['--no-sandbox','--disable-gpu'])
        page=browser.new_page(viewport=dict(width=412,height=850),is_mobile=True,has_touch=True,device_scale_factor=2,timezone_id="America/Toronto")
        page.set_default_timeout(2600)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.add_init_script(BRIDGE+CHAT_BRIDGE+"""
window.historyEvents=[{kind:"Food name",status:"OK",at:Date.now(),host:"world.openfoodfacts.org",detail:"Plain yogurt <b>test</b>"}];
Object.assign(Android,{
 networkHistory:()=>JSON.stringify({offline:noNetwork,events:historyEvents}),
 clearNetwork(){historyEvents=[]},
 eraseLocal(){window.confirmInvoked=true},
 action(){return window.goTo||'home'}
});
""")
        assets=Path(os.environ.get('LEGACY_ASSETS',str(ASSETS)))
        def serve(r):
            name=urlsplit(r.request.url).path.lstrip('/')
            if r.request.url==ORIGIN+name and '/' not in name and (assets/name).is_file():
                r.fulfill(path=assets/name)
            else:
                errors.append(r.request.url)
                r.abort()
        page.route("**/*",serve)
        def action(a):return page.locator(f'[data-act="{a}"]').first
        def click(a):
            action(a).click()
            assert not errors,errors
        def check():
            assert not errors,errors
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert not page.evaluate('Number(sessionStorage.unexpected||0)')
        def snap(name):
            check()
            if previews:
                page.evaluate('window.scrollTo(0,0)')
                page.screenshot(path=Path(previews)/(name+".png"))
        def diary():return page.evaluate("JSON.parse(localStorage.diary||'{}')")
        def scan(i,k,c):
            page.evaluate("s=>{window.scan=s;frEvent('scan','')}",dict(kind="meal",id=i,thumb=THUMB,items=[dict(name="Rice bowl",kcal=k,carbs=c,protein=12,fat=5,sodium=231,estimated=True)]))
        try:
            page.goto(ORIGIN+'index.html')
            scan("legacy",388,73)
            page.fill('#mealname','Lunch')
            click('commit')
            assert page.evaluate("widget.kcal===388 && widget.carbs===73")
            legacy=page.evaluate("localStorage.diary")
            page.evaluate("localStorage.clear()")
            assets=ASSETS
            page.reload()
            page.evaluate("raw=>frEvent('restore',raw)",legacy)
            click("yes")
            assert page.evaluate("widget.kcal===388 && widget.carbs===73")
            assert diary()['meals'][0]['name']=='Lunch' and not diary()['pref']['online']
            page.reload()
            snap("today")
            print('Passed backup transfer, retained meal, online preference reset and widget totals.')
            click("prHome")
            expect(page.locator(".prEvent p")).to_have_text("Plain yogurt <b>test</b>")
            page.evaluate("historyEvents[0].detail='Plain Greek yogurt';historyEvents[0].status='Completed';frEvent('resume','')")
            snap("privacy")
            click('prNetwork')
            click('clearNetworkNow')
            click('yes')
            assert page.evaluate("!historyEvents.length")
            page.locator('#frOffline').check()
            expect(page.locator('#frOffline')).to_be_checked()
            click("prDelete")
            assert page.evaluate("confirmInvoked")
            assert len(diary()["meals"])==1
            click("back")
            page.evaluate("window.goTo='outside';frEvent('intent','')")
            expect(page.locator('#page')).to_contain_text("Pasted from outside browser")
            assert not page.evaluate("Number(sessionStorage.reads||0)")
            page.evaluate("window.goTo='ask';frEvent('intent','')")
            click('askMode:online')
            expect(page.locator("#askOpen")).to_be_hidden()
            assert page.evaluate("!opened.length")
            click("askMode:local")
            page.fill('#askQuestion','How many carbs do I have left?')
            click('askSend')
            expect(page.locator("#askReply")).to_contain_text("157 g")
            print('Passed activity privacy, offline, delete request, widget routes, no auto clipboard and remaining target.')
            page.reload()
            scan("mismatch",210,129)
            expect(page.locator("#page")).to_contain_text('129 g')
            snap("check-nutrition")
            click("commit")
            expect(page.locator('#sheet')).to_contain_text("129 g")
            assert len(diary()["meals"])==1
            click("close")
            click("edit:0")
            click("pasteReplace")
            page.fill("#pasteText","Chicken salad\nCalories 210 kcal\nProtein 19 g\nCarbs 13 g\nFat 9 g\nSodium 380 mg")
            click("parsePaste")
            click("applyPaste")
            page.fill("#mealname","Salad")
            page.fill("#place","Garden Cafe")
            page.locator('.orderNote summary').click()
            page.fill('#orderNotes','Extra chicken, dressing on the side')
            click("cookPin")
            page.fill('#cookOrderName','Regular salad')
            click('cookStoreSave')
            saved=diary()['places'][0]
            assert saved['orders'][0]['customizations'].startswith('Extra chicken')
            click('commit')
            assert page.evaluate("widget.kcal===598 && widget.carbs===86")
            assert diary()['meals'][1]['items'][0]['carbs']==13
            print('Passed 210 kcal and 129 g protection, local correction, photo carb totals and order notes.')
            page.evaluate("""()=>{let old=JSON.parse(localStorage.diary);old.meals.pop();localStorage.diary=JSON.stringify(old)}""")
            page.reload()
            click('saved')
            click('cookSpots')
            click('cookSpot:'+saved['id'])
            expect(page.locator('#sheet')).to_contain_text('Extra chicken')
            snap("saved-orders")
            click('fastOrder0')
            assert page.evaluate("widget.kcal===598 && widget.carbs===86")
            assert diary()['meals'][1]['customizations'].startswith('Extra chicken')
            click('undoOrder')
            assert len(diary()['meals'])==1 and page.evaluate("widget.carbs===73")
            for w in (320,360,412):
                page.set_viewport_size(dict(width=w,height=800))
                page.reload()
                check()
                click('prHome')
                check()
            print("Passed one-tap order, undo, phone widths and no unexpected network traffic.")
        except Exception:
            print(errors,page.inner_text('body')[:1050])
            raise
        finally:browser.close()
if __name__=='__main__':test()

