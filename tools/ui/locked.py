"""Synthetic screen state, notification, international search and resume checks.
No network access. Run with the same environment as discovery.py.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
assets=Path(__file__).resolve().parents[2]/'app/src/main/assets'
out=Path('check')
out.mkdir(exist_ok=True)
with sync_playwright() as w:
    b=w.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox','--disable-gpu'])
    p=b.new_page(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
    p.set_default_timeout(2500)
    errors=[]
    p.on('pageerror', lambda e:errors.append(str(e)))
    p.add_init_script("""window.front=true;window.alerts=false;window.sent=[];window.opened=[];window.route='home';
    window.Android={
      prepare:r=>r,load:()=>localStorage.d||'',save:(v,s)=>{localStorage.d=v;Android.update(s);return true},
      update:s=>{window.sum=JSON.parse(s)},refreshWidgets:()=>2,
      lookupText:(s,q,i)=>{sent.push([i,s,q]);return true},
      configureId:()=>-1,action:()=>route,ids:()=>'[17,18]',config:()=>'{}',
      result:()=>localStorage.scan||'{}',discard(){delete localStorage.scan},retry(){return true},
      pick(...a){window.args=a},ready(){},status:()=>'{}',exit(){},notices:()=>'abc',isDark:()=>false,
      canReview:()=>front,alertsEnabled:()=>alerts,manageAlerts(){alerts=!alerts;frEvent('alerts','')},
      searchWeb(q){window.opened.push(q)}
    }""")
    p.route('**/*',lambda r:r.fulfill(path=assets/r.request.url.split('/')[-1]) if r.request.url.startswith('https://foodrings.invalid/') else r.abort())
    p.goto('https://foodrings.invalid/index.html')
    ev=p.evaluate
    loc=lambda a:p.locator('[data-act="'+a+'"]')
    act=lambda a:loc(a).first.click()
    def snap(name):
        assert ev("document.documentElement.scrollWidth<=window.innerWidth"),name
        p.screenshot(path=str(out/(name+'.png')))
    def scan(result):
        ev("r=>{localStorage.scan=JSON.stringify(r);frEvent('scan','')}",result)
    def open_alert():
        ev("route='scanResult';frEvent('intent','');front=true;frEvent('resume','')")
    try:
        act('photo');act('alertSettings');assert 'You can lock' in loc('alertSettings').inner_text()
        p.check('#scanNames');snap('meal13')
        act('gallery');act('local');scan(dict(busy='meal'));snap('scanning')
        ev('front=false')
        scan(dict(id='r1',kind='meal',lookupHandled=True,items=[dict(name='Majboos',grams=250)],
                  publicLookup=dict(query='Majboos',result=dict(results=[dict(name='Majboos rice',grams=100,kcal=180,protein=6,unit='100 g',source='Open Food Facts')]))))
        assert not loc('product:0').count() and ev('!!localStorage.scan')
        open_alert()
        assert loc('product:0').count()==1 and ev('sent.length===0')
        snap('ready13')
        act('product:0');assert p.input_value('#weight')=='250'
        act('include');act('commit')
        assert ev('sum.kcal===450&&sum.protein===15&&!localStorage.scan')
        ev("frEvent('intent','');frEvent('resume','')")
        assert ev('JSON.parse(localStorage.d).meals.length===1&&sum.kcal===450')
        print('Passed locked scan, no repeat lookups, tap to review, serving and single save.')
        # Simulate a new activity with only the persisted scan still present.
        ev("localStorage.scan=JSON.stringify({id:'r2',kind:'meal',lookupHandled:true,items:[{name:'Chicken korma'}]})")
        p.reload();assert loc('progress').count()
        open_alert();assert loc('edit:0').count()==1
        assert ev('JSON.parse(localStorage.d).meals.length===1')
        act('commit');assert ev('JSON.parse(localStorage.d).meals.length===2')
        act('photo');act('camera');scan(dict(busy='meal'));ev('front=false')
        scan(dict(id='r3',kind='meal',error='No clear match',thumb='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRikAAAAASUVORK5CYII=',lookupHandled=True))
        open_alert();assert p.input_value('#query')==''
        p.fill('#query','牛乳');p.wait_for_timeout(210)
        assert not loc('choose:0').count()
        act('browser');act('close');assert ev('!opened.length')
        act('browser');act('yes');assert ev('opened')==['牛乳']
        p.fill('#query','chicken korma');p.wait_for_timeout(260)
        assert 'UK data' in p.inner_text('#matches')
        snap('world13');act('abandon');act('yes')
        print('Passed pending result after restart, no match, Google opt-in and international search.')
        act('restaurant');act('world');p.fill('#rest','Pret A Manger');p.fill('#city','London, UK');act('searchPlaces')
        assert ev('sent.at(-1).slice(1)')==['worldPlace','Pret A Manger, London, UK']
        ev("""()=>{const [n,s]=sent.at(-1);frEvent('lookup',JSON.stringify([n,s,JSON.stringify({results:[{name:"Pret A Manger",location:"London, United Kingdom"}]})]))}""")
        snap('worldplaces');assert 'United Kingdom' in loc('place:0').inner_text()
        act('canada');assert loc('place:0').count()==0
        assert not errors,errors
        print('Passed location filters including worldwide to Canada and discarding old results.')
    except Exception:
        print(errors,p.inner_text('body')[:550])
        snap('lockerror')
        raise
    finally:
        b.close()
