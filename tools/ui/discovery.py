"""FoodRings public search, photo recovery, meal and widget handoff.
Run with Python Playwright and Chromium. All responses are fixtures.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os

assets = Path(__file__).resolve().parents[2] / 'app/src/main/assets'
out = Path('check')
out.mkdir(exist_ok=True)
thumb='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRikAAAAASUVORK5CYII='
product=dict(name='Test pilaf', kcal=150,protein=4,grams=100,unit='100 g',source='Open Food Facts',matchNote='Canada · Barcode 123456789012')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox','--disable-gpu'])
    p=b.new_page(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
    p.set_default_timeout(2300)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.add_init_script("""window.sent=[];window.redraws=0;
    window.Android={
      prepare:r=>r,load:()=>localStorage.d||'',save:(v,s)=>{localStorage.d=v;Android.update(s);return true},
      update:s=>{window.redraws++;window.sum=JSON.parse(s)},refreshWidgets:()=>2,
      lookupText:(scope,q,i)=>{window.sent.push([i,scope,q]);return true},
      configureId:()=>-1,action:()=>'home',ids:()=>'[17,18]',config:()=>'{}',
      result:()=>JSON.stringify(window.result||{}),discard(){window.result=null},retry(){window.result={busy:'meal'};return true},
      pick(...a){window.args=a},ready(){},status:()=>'{}',exit(){},notices:()=>'abc',isDark:()=>false
    }""")
    p.route('**/*',lambda r:r.fulfill(path=(assets.parents[3]/'tools/public/fixtures/menus.js') if r.request.url.endswith('/moremenus.js') else assets/r.request.url.split('/')[-1]) if r.request.url.startswith('https://foodrings.invalid/') else r.abort())
    p.goto('https://foodrings.invalid/index.html')
    ev=p.evaluate
    loc=lambda a:p.locator('[data-act="'+a+'"]')
    act=lambda a:loc(a).first.click()
    def snap(name):
        assert ev("document.documentElement.scrollWidth<=window.innerWidth"),name
        p.screenshot(path=str(out/(name+'.png')))
    def scan(sid,items,**kv):
        ev("r=>{window.result=r;frEvent('scan','')}",dict(kind='meal',id=str(sid),thumb=thumb,items=items,**kv))
    def answer(rows,n=-1,err=''):
        ev("""([n,rs,e])=>{const [t,s]=window.sent.at(n);frEvent('lookup',JSON.stringify([t,s,JSON.stringify({results:rs,error:e})]))}""",[n,rows,err])
    def expect_requests(n):
        assert ev('sent.length')==n,ev('sent')
    try:
        act('photo');act('gallery');act('local')
        scan(1,[dict(name='Majboos',grams=200)],alternatives=['Lamb pilaf','Chicken biryani'])
        assert loc('choose:0').count() and 'Similar foods' in p.inner_text('body')
        snap('broader');expect_requests(0)
        act('later');act('progress');assert p.input_value('#query')=='Majboos'
        act('altName:1');assert p.input_value('#query')=='Lamb pilaf'
        expect_requests(0);act('searchProducts')
        assert ev('sent[0].slice(1)')==['food','Lamb pilaf']
        p.fill('#query','rice pilaf');p.wait_for_timeout(250)
        answer([product]);assert loc('product:0').count()==0
        expect_requests(1);act('searchProducts');answer([product]);snap('webfood')
        act('product:0');assert p.input_value('#weight')=='200'
        act('include');assert loc('findMissing:0').count()==0
        assert ev('result===null')
        act('commit');assert ev('sum.kcal===300 && sum.protein===8')
        assert ev("JSON.parse(localStorage.d).meals[0].thumb") == thumb
        assert ev("!('unmatched' in JSON.parse(localStorage.d).meals[0])")
        print('Passed unmatched photo, alternatives, late network response, online portion and meal save.')
        act('settings');act('refreshWidgets')
        assert 'Update sent to 2 widgets' in p.inner_text('#sheet')
        snap('refresh');act('close')
        before=ev('redraws');ev("frEvent('resume','')")
        assert ev('redraws')>before and ev('sum.kcal')==300
        p.check('#autoNames');act('home')
        act('photo');p.fill('#hint','Private note');act('camera')
        assert ev('args[2]===false')
        scan(2,[dict(name='Test entree',kcal=123),dict(name='Majboos',grams=90)],hint='Private note')
        expect_requests(3)
        assert ev('sent.at(-1).slice(1)')==['food','Majboos']
        answer([],err='Search unavailable. Try a local match.')
        assert 'Search unavailable' in p.inner_text('#remote')
        act('choose:0');act('include')
        assert loc('edit:1').count()==1
        act('attachPlace');p.fill('#rest','Bakery');p.fill('#city','Mississauga')
        expect_requests(3);act('searchPlaces')
        assert ev('sent.at(-1).slice(1)')==['place','Bakery, Mississauga']
        answer([dict(name='Bakery & Café',location='Example Road, Mississauga, ON'),dict(name='<b>Plain text</b>',location='Ontario')])
        assert '<b>Plain text</b>' in loc('place:1').inner_text()
        snap('branches');act('place:0');act('commit')
        assert ev("JSON.parse(localStorage.d).meals[1].branch")=='Example Road, Mississauga, ON'
        assert ev('sum.partial.protein===true && sum.kcal>423')
        print('Passed refresh, unchanged totals, mixed plate, name-only request, partial values and branch attachment.')
        act('photo');act('gallery')
        scan(3,[],error='No clear food match',hint='Victoria sponge')
        assert p.input_value('#query')=='Victoria sponge'
        expect_requests(4);act('retry')
        scan(4,[],error='No clear food match',alternatives=['Salad'])
        assert loc('altName:0').inner_text()=='Salad'
        expect_requests(4);assert not loc('choose:0').count()
        act('back');assert loc('findMissing:0').count()==1 and not loc('findMissing:1').count()
        act('findMissing:0');p.fill('#query','Hand entered');act('manual')
        p.fill('#f_kcal','80');act('usemanual');act('include');act('commit')
        assert ev("JSON.parse(localStorage.d).meals[2].items[0].kcal") == 80
        act('restaurant');assert p.locator('[data-act^="rest:"]').count()>=9
        p.fill('#rest','Example Kitchen 1');act('rest:0');assert loc('choose:0').count()
        act('choose:0');act('include');act('commit')
        assert 'Example Kitchen 1' in ev("JSON.parse(localStorage.d).meals[3].restaurant")
        act('photo');act('camera');scan(5,[dict(name='Majboos'),dict(name='Rice',kcal=180)])
        expect_requests(5);act('review');act('commit');assert 'Save matched foods only?' in p.inner_text('#sheet')
        act('yes');answer([product])
        assert ev("JSON.parse(localStorage.d).meals[4].items.length===1")
        assert loc('product:0').count()==0
        print('Passed manual recovery, recheck, Canadian menus and skipping a missing food with confirmation.')
        p.reload()
        assert ev('sum.kcal>683')
        act('settings');p.uncheck('#autoNames');act('home')
        act('photo');act('camera')
        scan(6,[dict(name='Majboos'),dict(name='Rice',kcal=185)])
        expect_requests(0);assert loc('findMissing:0').count()==1 and loc('edit:0').count()==1
        act('findMissing:0');expect_requests(0);act('choose:0');act('include');act('commit')
        assert ev('JSON.parse(localStorage.d).meals.length===6')
        assert not errors,errors
        print('Passed restart, opt-out and mixed meal resolved entirely offline.')
    except Exception:
        print(p.inner_text('body')[:750],errors)
        p.screenshot(path=str(out/'discovery-error.png'))
        raise
    finally:
        b.close()
