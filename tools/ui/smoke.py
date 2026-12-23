from playwright.sync_api import sync_playwright
from pathlib import Path
import os
assets=Path(__file__).resolve().parents[2]/'app/src/main/assets'
Path('check').mkdir(exist_ok=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox','--disable-gpu'])
 p=b.new_page(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
 p.set_default_timeout(2300)
 errors=[]
 p.on('pageerror',lambda e:(print('ERROR',e),errors.append(str(e))))
 p.on('console',lambda m:print(m.type,m.text[:200]) if m.type in ['error','warning'] else None)
 p.add_init_script("""window.Android={prepare:raw=>raw,ready(){},load:()=>localStorage.d||'',save:(v,s)=>{localStorage.d=v;window.sum=JSON.parse(s);return true},update:s=>window.sum=JSON.parse(s),configureId:()=>-1,action:()=>'home',ids:()=>'[17]',config:()=>'{}',result:()=>JSON.stringify(window.result||{}),discard(){window.result=null},pick(...a){window.args=a},setWidget(i,s){window.design=[i,JSON.parse(s)];return true},status:()=>'{}',product(code){window.result={busy:'barcode'};return true},exit(){},notices:()=>'test notices',isDark:()=>false};""")
 p.route('**/*',lambda r:r.fulfill(path=(assets.parents[3]/'tools/public/fixtures/menus.js') if r.request.url.endswith('/moremenus.js') else assets/r.request.url.split('/')[-1]))
 p.goto('https://foodrings.invalid/index.html')
 act=lambda a:p.locator('[data-act="'+a+'"]').first.click()
 fill=lambda a,v:p.fill('#'+a,v)
 ev=p.evaluate
 def snap(name):
  p.wait_for_timeout(120)
  print('PAGE',name,ev('document.documentElement.scrollWidth'),p.locator('h1').first.text_content() if p.locator('h1').count() else '-')
  p.screenshot(path='check/'+name+'.png')
 def result(q):ev("q=>{window.result=q;frEvent('scan','')}",q)
 try:
  snap('home'); act('goals');fill('g_kcal','2150');act('applygoals')
  act('search');fill('query','2 eggs and 1 cup rice');p.wait_for_timeout(230);snap('search');act('parsed');snap('review')
  fill('mealname','Breakfast');fill('place','Home');act('bookmark');act('commit');print('First',ev('sum.kcal'))
  assert ev('sum.kcal>150 && sum.goals.kcal==2150')
  old=ev('sum.kcal');p.reload();assert old==ev('sum.kcal')
  snap('logged');p.locator('[data-act^="meal:"]').first.click();act('edit:0');act('mult:0.5');act('include');act('commit');assert ev('sum.kcal')<old
  act('history');snap('hist');act('prev');act('log');act('manual');fill('foodname','Greek yogurt');fill('f_kcal','200');fill('f_protein','20');act('usemanual');act('include');act('commit');assert ev('JSON.parse(localStorage.d).meals.length')==2
  act('saved');snap('saved');p.locator('[data-act^="fav:"]').first.click();act('abandon');act('yes');act('home')
  act('restaurant');fill('rest','Example Kitchen 2');act('rest:0');snap('menu');act('choose:0');act('include');act('commit');assert 'Example Kitchen 2' in ev('JSON.parse(localStorage.d).meals[2].restaurant')
  act('photo');act('gallery');act('local');print('scan action',ev('args'));assert ev('!args[2]')
  result(dict(busy='meal'));result(dict(id='1',kind='meal',items=[dict(name='pizza')],warning='Estimate',source='offline'))
  snap('photo');act('edit:0');act('replace');fill('query','oatmeal');p.wait_for_timeout(280);act('choose:0');act('include')
  assert p.locator('[data-act^="edit:"]').count()==1 and 'pizza' not in p.locator('[data-act="edit:0"]').inner_text().lower()
  act('log');assert p.locator('[data-act="progress"]').count()==0
  act('review');act('commit')
  act('barcode');fill('digits','123456789012');act('lookup')
  result(dict(id='2',kind='barcode',code='123456789012',items=[dict(name='Vanilla yogurt',kcal=170,protein=18,grams=200,unit='1 cup')]))
  fill('weight','100');act('include');act('commit')
  assert ev('JSON.parse(localStorage.d).meals[4].items[0].kcal')==85
  act('log');act('label');act('camera')
  result(dict(id='3',kind='label',items=[dict(name='',kcal=100,protein=15,grams=100)],text='test'))
  fill('foodname','My cereal');act('usemanual');act('include');act('commit')
  act('log');act('receipt');act('gallery');result(dict(id='4',kind='receipt',lines=['Milk','Eggs','other']))
  p.locator('[data-line="1"]').check();act('addlines');act('commit')
  print('Meals',ev('JSON.parse(localStorage.d).meals.map(x=>x.name)'))
  assert ev('JSON.parse(localStorage.d).meals.length')==7
  p.locator('[data-act^="meal:"]').first.click();act('delete');act('yes');assert ev('JSON.parse(localStorage.d).meals.length')==6
  act('settings');p.select_option('#theme','light');snap('settings');act('designer');snap('design')
  for style in ['compact','detailed','bars','rings']:p.locator('[data-frd-style="'+style+'"]').click()
  p.locator('[data-frd-theme="dark"]').click()
  p.locator('.frd-save').click();print('Saved settings',ev('design'));assert ev('design[1].style')=='rings'
  act('privacy');p.check('#fallback');act('accept');act('home');act('photo');fill('hint','pasta');act('camera');assert ev('args')==['meal',True,True,True,'pasta']
  result(dict(id='5',kind='meal',source='FreeAPI Vision',items=[dict(name='spaghetti',grams=220,kcal=340,protein=13,carbs=63,fat=4),dict(name='tomatoes',grams=90,kcal=17,protein=1,carbs=4,fat=0)]))
  assert p.locator('[data-act^="edit:"]').count()==2
  act('abandon');act('yes');act('search');fill('query','nutter butter protin and yogurt');p.wait_for_timeout(360);act('parsed')
  assert p.locator('[data-act^="edit:"]').count()==2
  act('abandon');act('yes');act('designer');p.select_option('.frd-target select','17');p.locator('[data-frd-style="bars"]').click()
  ev('''()=>{const v=document.querySelector('input[type=range]');v.value=100;v.dispatchEvent(new Event('input',{bubbles:true}))}''')
  p.locator('.frd-save').click();assert ev('design[0]===17 && design[1].style==="bars" && design[1].transparency===100')
  ev("frEvent('restore',localStorage.d)");act('yes');p.reload();snap('restored');assert ev('JSON.parse(localStorage.d).meals.length')==6
  assert ev('JSON.parse(localStorage.d).pref.online===null && !JSON.parse(localStorage.d).pref.backup')
  assert not errors
  print('All passed')
 except:
  print(p.locator('body').inner_text()[:550]);snap('error');raise
 b.close()
