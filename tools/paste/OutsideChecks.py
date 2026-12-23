"""Test explicit external paste with simulated Android clipboard and previous diary.
Use LEGACY_ASSETS=/path/to/1.8.1/app/src/main/assets for the upgrade case.
All text and meals are fixtures. No external networks or real clipboard.
"""
from pathlib import Path
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
from FlowChecks import ASSETS,BRIDGE,ORIGIN,THUMB
from AskChecks import CHAT_BRIDGE,BOWL,SMALL
from TransferChecks import TABLE
CLIP="""
window.clip={status:'empty'};
window.reads=0;
Android.pasteAnswer=()=>{reads++;return JSON.stringify(clip)};
Android.clipboardText=()=>{throw new Error('Unexpected legacy call')};
Android.action=()=>window.action||'home';
"""
def test():
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--disable-gpu','--no-sandbox'])
        p=b.new_page(viewport={'width':360,'height':780},is_mobile=True,has_touch=True,timezone_id='America/Toronto')
        p.set_default_timeout(3000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.add_init_script(BRIDGE+CHAT_BRIDGE+CLIP)
        files=Path(os.getenv('LEGACY_ASSETS',str(ASSETS)))
        def serve(r):
            name=urlsplit(r.request.url).path.lstrip('/')
            if r.request.url==ORIGIN+name and '/' not in name and (files/name).is_file():r.fulfill(path=files/name)
            else:errors.append(r.request.url);r.abort()
        p.route('**/*',serve)
        def btn(a):return p.locator('[data-act="'+a+'"]').first
        def tap(a):
            btn(a).click()
            assert not errors,errors
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def snap(name):
            out=os.getenv("OUTSIDE_SHOTS")
            if out:
                p.screenshot(path=Path(out)/(name+'.png'))
        def copied(text):
            p.evaluate("s=>window.clip={status:'ok',text:s}",text)
        def diary():return p.evaluate('JSON.parse(localStorage.diary)')
        def reads():return p.evaluate('reads')
        try:
            p.goto(ORIGIN+'index.html')
            p.evaluate("""thumb=>{window.scan={kind:'meal',id:'photo',thumb,
                items:[{name:'Lunch',kcal:400,protein:30,carbs:52,fat:8,estimated:true}]};frEvent('scan','')}""",THUMB)
            p.fill('#mealname','Lunch')
            tap('commit')
            tap('waterQuick:'+diary()['meals'][0]['date'])
            before=diary()
            files=ASSETS
            p.reload()
            assert diary()==before
            assert p.evaluate('widget.kcal===400&&widget.carbs===52')
            print('Passed simulated in-place upgrade with existing meal, photo, water and widget data.')
            tap('ask')
            snap("ask")
            tap('askMode:online')
            p.select_option('#askProvider','Gemini')
            p.fill('#askWebText','What is the nutrition for chicken and rice?')
            p.evaluate("frEvent('resume','')")
            assert reads()==0
            copied('\u200b\n'*65+BOWL+'\n')
            tap('askPaste')
            assert reads()==1
            expect(p.locator('#paste_0_kcal')).to_have_value('630')
            expect(p.locator('#paste_0_macros')).to_contain_text('65 g')
            expect(p.locator('#paste_0_macros')).to_contain_text('52 g')
            assert diary()==before
            snap("preview")
            tap('editPaste')
            expect(p.locator('#pasteText')).to_have_value(BOWL)
            tap('back')
            expect(p.locator('#askProvider')).to_have_value('Gemini')
            expect(p.locator('#askWebText')).to_have_value('What is the nutrition for chicken and rice?')
            assert reads()==1
            tap('askMode:local')
            p.fill('#askQuestion',SMALL)
            expect(btn('askPaste')).to_contain_text('Review answer above')
            tap('askPaste')
            assert reads()==1
            expect(p.locator('#paste_0_kcal')).to_have_value('520')
            tap('editPaste');tap('back')
            expect(p.locator('#askQuestion')).to_have_value(SMALL)
            tap('askManual')
            expect(p.locator('#paste_0_kcal')).to_have_value('630')
            assert reads()==2
            assert diary()==before
            print('Passed direct clipboard to preview, already-entered answer, Back and original prompt retention.')
            p.reload();tap('ask')
            p.fill('#askQuestion','Do you have 100 calorie meals with 12 g of protein?')
            expect(btn('askPaste')).to_contain_text('Paste & read')
            p.fill('#askQuestion','Fish taco\nProtein: 15 g\nCarbs: 18 g\nFat: 8 g')
            expect(btn('askPaste')).to_contain_text('Review answer above')
            tap('askPaste')
            expect(p.locator('#paste_0_kcal')).to_have_value('')
            expect(p.locator('#paste_0_macros')).to_contain_text('18 g')
            assert reads()==0 and diary()==before
            print('Passed partial macros with calories left blank.')
            for w,h in [(320,490),(360,330),(412,850)]:
                p.set_viewport_size({'width':w,'height':h})
                for theme in ('dark','light'):
                    p.reload()
                    tap('ask')
                    p.evaluate("t=>document.body.classList.toggle('light',t==='light')",theme)
                    tap('askMode:online')
                    p.fill('#askWebText',TABLE)
                    expect(btn('askPaste')).to_contain_text('Review answer above')
                    tap('askPaste')
                    assert reads()==0
                    expect(p.locator('#paste_1_macros')).to_contain_text('64 g')
                    expect(p.locator('#paste_1_macros')).to_be_visible()
                    tap('editPaste')
                    expect(p.locator('#pasteText')).to_have_value(TABLE)
                    tap('back')
                    p.fill('#askWebText','')
                    tap('askPaste')
                    assert reads()==1
                    expect(p.locator('#pasteError')).to_be_in_viewport()
                    expect(btn('clipboard')).to_be_in_viewport()
                    if w==412 and theme=='dark':snap('empty')
                    if w==360 and theme=='light':snap('short')
                    copied(BOWL)
                    tap('clipboard')
                    assert reads()==2
                    expect(p.locator('#paste_0_kcal')).to_have_value('630')
                    assert diary()==before
            print('Passed both themes, short viewports, per-serving options, visible recovery and retry.')
            p.set_viewport_size({'width':360,'height':780})
            p.reload();tap('ask')
            for status,msg in [('empty','No copied'),('focus','front'),('unsupported','text'),('long','long'),('denied','unavailable')]:
                p.evaluate('s=>window.clip={status:s}',status)
                tap('askPaste')
                expect(p.locator('#pasteError')).to_contain_text(msg)
                tap('back')
            for text,phrase in [('https://example.invalid/meal','link'),('   \n\u200b\ufeff','No copied'),('x'*12001,'too long'),('<h2 id="bad">Plain words only</h2>','No nutrition')]:
                copied(text)
                tap('askPaste')
                expect(p.locator('#pasteError')).to_contain_text(phrase)
                assert not p.locator('#bad').count()
                tap('back')
            tap('askMode:online')
            p.fill('#askWebText','What is in one bagel?')
            tap('askOpen')
            copied(p.evaluate('opened[0][1]'))
            tap('askPaste')
            expect(p.locator('#pasteError')).to_contain_text('your question')
            assert diary()==before and p.evaluate('!chatLog.length')
            print('Passed unavailable clips, unsafe markup, copied link, no numbers, prompt-only and oversized copy.')
            p.reload()
            p.evaluate("window.action='outside';frEvent('intent','')")
            assert reads()==0
            expect(p.locator('#pasteText')).to_be_visible()
            tap('back');tap('ask');tap('askManual')
            assert reads()==0
            p.fill('#pasteText',BOWL)
            tap('parsePaste')
            tap('applyPaste')
            assert diary()==before
            tap('commit')
            assert len(diary()['meals'])==2 and diary()['meals'][0]==before['meals'][0]
            assert diary()['meals'][1]['items'][0]['source']=='Pasted from outside browser'
            assert p.evaluate('widget.kcal===1030&&widget.carbs===117')
            assert not errors and not p.evaluate('Number(sessionStorage.unexpected||0)')
            print('Passed no clip reads on widget intent or manual entry. Single save and existing diary untouched.')
        except Exception:
            print(p.inner_text('body')[:850],errors)
            raise
        finally:b.close()

if __name__=='__main__':test()
