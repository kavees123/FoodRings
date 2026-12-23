"""Verify that a 1.8.0 diary can move safely, and radio choices are readable.
Use CHROME for a Chromium binary, LEGACY_ASSETS for the optional 1.8.0 files.
All test data is synthetic. No external service or real clipboard is used.
"""
import json,os
from urllib.parse import urlsplit
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from FlowChecks import ORIGIN,ASSETS,THUMB,BRIDGE
from AskChecks import CHAT_BRIDGE
TABLE="""Chicken rice bowl
| Nutrient | Per 100 g | Per serving |
|---|---|---|
| Calories | 125 | 500 |
| Protein | 8 g | 32 g |
| Carbs | 16 g | 64 g |
| Fat | 4 g | 16 g |"""

extension="""
Object.assign(Android, {
 importDiary(){frEvent('transfer',window.payload)},
 saveTransfer(raw,summary,rev,today) {
  let old=JSON.parse(localStorage.diary||'{}');
  if(window.denied||rev!==(old.rev||''))return false;
  return Android.save(raw,summary)
 }
});
"""
def run():
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--disable-gpu','--no-sandbox'])
        p=b.new_page(viewport={'width':360,'height':780},device_scale_factor=1,is_mobile=True,has_touch=True,timezone_id='America/Toronto')
        p.set_default_timeout(3800)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.add_init_script(BRIDGE+CHAT_BRIDGE+extension)
        folder=Path(os.getenv('LEGACY_ASSETS',str(ASSETS)))
        def serve(r):
            name=urlsplit(r.request.url).path.lstrip('/')
            if r.request.url==ORIGIN+name and '/' not in name and (folder/name).is_file():
                r.fulfill(path=folder/name)
            else:
                r.abort()
                errors.append(r.request.url)
        p.route('**/*',serve)
        def saved():
            return p.evaluate("JSON.parse(localStorage.diary||'{}')")
        def act(a):
            return p.locator('[data-act="'+a+'"]').first
        def click(a):
            act(a).click()
            assert not errors,errors
        def snap(name):
            if os.environ.get('SCREEN_TEST_DIR'):
                p.screenshot(path=Path(os.environ['SCREEN_TEST_DIR'])/(name+'.png'))
        def select(data):
            p.evaluate("x=>window.payload=x",json.dumps(data))
            click("transfer")
        def choose():
            click('paste')
            p.fill("#pasteText",TABLE)
            click('parsePaste')
        def fit():
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert not errors,errors
        try:
            p.goto(ORIGIN+'index.html')
            p.evaluate("""thumb=>{window.scan={kind:'meal',id:'photo',thumb,
             items:[{name:'Lunch',kcal:400,protein:30,carbs:52,fat:8,estimated:true}]};frEvent('scan','')}""",THUMB)
            p.fill('#mealname','Lunch')
            click('commit')
            click('paste')
            p.fill("#pasteText","Berry oatmeal\nCalories 310\nProtein 13 g\nCarbs 42 g\nFat 10 g")
            click('parsePaste')
            click('applyPaste')
            click('commit')
            click("waterQuick:"+saved()['meals'][0]['date'])
            old=saved()
            assert len(old['meals'])==2 and len(old['drinks'])==1
            assert p.evaluate('widget.kcal===710&&widget.carbs===94')
            p.evaluate("localStorage.clear()")
            folder=ASSETS
            p.reload()
            snap('start')
            select(old)
            expect(p.locator('#sheet')).to_contain_text('2 meals in the backup')
            expect(p.locator('#sheet')).to_contain_text('710 kcal')
            expect(p.locator('#sheet')).to_contain_text('94 g')
            snap('preview')
            click('close')
            assert not saved()
            p.evaluate("window.denied=true")
            select(old)
            click('transferYes')
            assert not saved()
            p.evaluate('window.denied=false')
            select(old)
            click('transferYes')
            assert saved()['meals']==old['meals'] and saved()['drinks']==old['drinks']
            assert saved()['meals'][0]['thumb']==THUMB
            p.reload()
            assert p.evaluate('widget.kcal===710&&widget.carbs===94')
            snap('today')
            click('settings')
            select(old)
            expect(p.locator('#sheet')).to_contain_text('Already up to date')
            expect(act('transferYes')).to_have_count(0)
            click('close')
            select({'format':'invalid'})
            assert saved()['meals']==old['meals']
            print('Passed transfer of two meals, photo, water, calories, carbs, cancel, rejected write, malformed file, repeated import and restart.')
            for w in [320,360,412,480]:
                p.set_viewport_size({'width':w,'height':780})
                for theme in ('dark','light'):
                    p.reload()
                    p.evaluate("x=>document.body.classList.toggle('light',x==='light')",theme)
                    expect(p.get_by_role('button',name='Ask AI',exact=True)).to_be_in_viewport()
                    assert act('ask').bounding_box()['y']<65
                    fit()
                    click('ask')
                    expect(p.locator('#askQuestion')).to_be_visible()
                    click('askPaste')
                    p.fill('#pasteText',TABLE)
                    click('parsePaste')
                    fit()
                    for i in (0,1):
                        el=p.locator('#paste_'+str(i)+'_entry')
                        assert el.locator('input[type=radio]').bounding_box()['width']<=25
                        assert el.locator('.grow').bounding_box()['width']>85
                        assert el.locator('.pasteChoice').bounding_box()['height']<200
                        for k,v in zip(['protein','carbs','fat'],([8,16,4],[32,64,16])[i]):
                            node=el.locator('[data-key="'+k+'"] strong')
                            expect(node).to_be_visible()
                            expect(node).to_have_text(str(v)+' g')
                        expect(el.locator('[data-pick]')).not_to_be_checked()
                    expect(act('applyPaste')).to_be_disabled()
                    if w==360:snap('choices-'+theme)
                    p.locator('#paste_1_macros').click()
                    expect(p.locator('#paste_1_pick')).to_be_checked()
                    p.fill('#paste_1_times','0.5')
                    expect(p.locator('#paste_1_macros')).to_contain_text('32 g')
                    expect(p.locator('#paste_1_total')).to_have_text('250 kcal')
                    expect(p.locator('#pickedSummary')).to_contain_text('16 g protein')
                    fit()
            print('Passed Ask AI and preselection macros at four widths and both themes. All option controls are compact and whole-card selection works.')
            click('applyPaste')
            click('commit')
            assert p.evaluate('widget.kcal===960&&widget.carbs===126')
            before=saved()
            amended=json.loads(json.dumps(old))
            amended['meals'][0]['name']='Old lunch label'
            extra=json.loads(json.dumps(amended['meals'][1]))
            extra.update(id='late113',name='Snack')
            amended['meals'].append(extra)
            click('settings')
            select(amended)
            click('transferYes')
            assert len(saved()['meals'])==4 and saved()['meals'][:3]==before['meals']
            assert saved()['drinks']==old['drinks'] and p.evaluate('widget.kcal===1270&&widget.carbs===168')
            click('paste')
            p.fill('#pasteText',"Mineral water\nCalories 0\nCarbs 0 g")
            click('parsePaste')
            expect(p.locator('#paste_0_macros [data-key="carbs"] strong')).to_have_text('0 g')
            expect(p.locator('#paste_0_macros [data-key="fat"] strong')).to_have_text('—')
            assert not errors and not p.evaluate("Number(sessionStorage.unexpected||0)")
            print('Passed merge of new IDs only, no double count, retained edits, missing and zero amounts.')
        except Exception:
            print(p.inner_text('body')[:1100],errors)
            raise
        finally:
            b.close()
if __name__=='__main__':run()
