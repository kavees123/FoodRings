"""Exercise all widget styles, shortcut settings and browser previews in isolation.
Run with Chromium and Python Playwright. Set PREVIEW_DIR to retain mockups."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os

ASSETS = Path(__file__).resolve().parents[2]/'app'/'src'/'main'/'assets'
SAMPLE = {'kcal': 1420, 'protein': 112, 'carbs': 148, 'fat': 42,
          'goals': {'kcal':2000, 'protein':140, 'carbs':230, 'fat':67}}
out=Path(os.environ['PREVIEW_DIR']) if os.getenv('PREVIEW_DIR') else None
if out: out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'),headless=True,args=['--no-sandbox'])
    p=b.new_page(viewport={'width':410,'height':810},device_scale_factor=2,offline=True)
    p.set_default_timeout(3000)
    errors=[]
    p.on('pageerror', lambda err:errors.append(str(err)))
    p.set_content('<!DOCTYPE html><html><meta name="viewport" content="width=device-width,initial-scale=1"/><body><main id="host"></main></body></html>')
    for path in ['main.css','designer.css']: p.add_style_tag(path=ASSETS/path)
    for path in ['lucide.js','designer.js']: p.add_script_tag(path=ASSETS/path)
    def render(config=None,favs=None,data=SAMPLE):
        p.evaluate("""([c,favs,data])=>{
            window.Android={config:()=>JSON.stringify(c||{}),ids:()=>"[7,8]",isDark:()=>true};
            document.body.classList.toggle('light',c?.theme==='light');
            window.saved=null;
            showDesigner(document.querySelector("#host"),0,data,(id,config)=>window.saved=config,()=>{},favs||[]);
        }""",[config,favs,data])
        expect(p.locator('.frd-panel')).to_be_visible()
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors, errors
    def store(name):
        if not out: return
        clear_bg=p.add_style_tag(content=""".frd-designer .frd-scene,.frd-designer,body,html {background:transparent!important}
         .frd-designer .frd-scene:before{display:none!important}""")
        p.locator('.frd-panel').screenshot(path=out/(name+'.png'),omit_background=True)
        clear_bg.evaluate("el=>el.remove()")
    render()
    expect(p.locator('.frd-orbitArt')).to_be_visible()
    expect(p.locator('.frd-quick')).to_have_value('ask')
    expect(p.locator('.frd-lens svg.lucide-sparkles')).to_have_count(1)
    p.select_option('.frd-quick','photo')
    expect(p.locator('.frd-lens svg.lucide-camera')).to_have_count(1)
    p.locator('.frd-save').click()
    assert p.evaluate("saved.shortcut==='photo'")
    render({'shortcut':'unknown'})
    expect(p.locator('.frd-quick')).to_have_value('ask')
    for w in [300,320,360,410]:
        p.set_viewport_size({'width':w,'height':810})
        render({'style':'orbit','shortcut':'ask','theme':'dark','transparency':0})
        assert p.evaluate('Array.from(document.querySelectorAll(".frd-style")).every(b=>b.scrollWidth<=b.clientWidth+1)')
    if out: p.screenshot(path=out/'designer.png')
    for theme in ['dark','light']:
        render({'theme':theme,'transparency':0})
        expect(p.locator('.frd-lens svg.lucide-sparkles')).to_have_count(1)
        expect(p.locator('.frd-scene')).to_contain_text('148')
        p.locator('.frd-save').click()
        assert p.evaluate("saved.shortcut==='ask'")
        for action in ['ask','outside','screenshot','paste','voice','water','photo','favourites','search','barcode','quickFav','none']:
            render({'theme':theme,'transparency':0,'shortcut':action,'favouriteId':'f1'},[{'name':'Fruit bowl','id':'f1'}])
            expect(p.locator('.frd-lens')).to_have_count(0 if action=='none' else 1)
            if action!='none':expect(p.locator('.frd-lens svg')).to_have_count(1)
            if action in ['ask','outside','screenshot','water','voice','photo']:store('orbit-'+theme+'-'+action)
            p.locator('.frd-save').click()
            assert p.evaluate('saved.shortcut')==action
        for style in ['compact','rings','bars','detailed']:
            render({'style':style,'theme':theme,'transparency':0,'shortcut':'voice'})
            store(style+'-'+theme)
    render({'style':'orbit','privacy':True})
    expect(p.locator('.frd-scene')).to_contain_text('Open diary')
    assert '1,420' not in p.locator('.frd-scene').inner_text()
    render({'style':'orbit','remaining':True},data={**SAMPLE,'partial':{'carbs':True}})
    expect(p.locator('.frd-scene')).to_contain_text('—')
    expect(p.locator('.frd-scene')).to_contain_text('580')
    render({'style':'orbit','shortcut':'quickFav'})
    expect(p.locator('.frd-save')).to_be_disabled()
    favs=[{'id':'f1','name':'Oats'}, {'id':'f2','name':'Yogurt <i> & fruit','restaurant':'Cafe'}]
    render({'style':'orbit','shortcut':'quickFav','favouriteId':'removed'},favs)
    expect(p.locator('.frd-save')).to_be_disabled()
    p.select_option('.frd-fav','f2')
    p.locator('.frd-save').click()
    assert p.evaluate('saved.favouriteId')=='f2'
    p.select_option('.frd-quick','voice')
    expect(p.locator('.frd-fav')).not_to_be_visible()
    p.locator('.frd-save').click()
    assert p.evaluate('saved.favouriteId')==''
    assert not errors,errors
    print("Passed all widget previews, compact screens, shortcut selection and missing favourite.")
    b.close()
