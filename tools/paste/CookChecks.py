"""Offline recipe and favourite restaurant checks using a simulated Android bridge.
Run with CHROME pointing to Chromium and Playwright installed.
"""
import os
from urllib.parse import urlsplit
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import expect, sync_playwright
from FlowChecks import ASSETS, ORIGIN, BRIDGE, THUMB


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu','--no-sandbox'])
        p = browser.new_page(viewport={'width':360,'height':800}, is_mobile=True, has_touch=True,
                             timezone_id='America/Toronto',service_workers='block')
        p.set_default_timeout(3500)
        p.clock.set_fixed_time(datetime(2026,12,21,12,30,tzinfo=ZoneInfo('America/Toronto')))
        errors=[]
        p.on('pageerror',lambda error:errors.append(str(error)))
        p.add_init_script(BRIDGE)

        def route(r):
            name=urlsplit(r.request.url).path.lstrip('/')
            if (r.request.url==ORIGIN+name and '/' not in name and
                name.endswith(('.html','.css','.js','.svg','.webp','.woff2')) and (ASSETS / name).is_file()):
                r.fulfill(path=ASSETS / name)
            else:
                errors.append(r.request.url)
                r.abort()
        p.route('**/*',route)

        def diary():
            return p.evaluate("JSON.parse(localStorage.diary||'{}')")
        def action(name):
            return p.locator('[data-act="'+name+'"]').first
        def click(name):
            action(name).click()
            assert not errors, errors
        def mobile():
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert not errors,errors
            assert not p.evaluate("Number(sessionStorage.unexpected || 0)")

        try:
            p.goto(ORIGIN+'index.html')
            p.evaluate("scan=>{window.scan=scan;frEvent('scan','')}",dict(kind='meal',id='batch1',thumb=THUMB,
              items=[dict(name='Rice in pan',kcal=2000,protein=100,grams=1000,carbs=200,fibre=10,
                          carbsExcludeFibre=True),dict(name='Curry sauce',kcal=800,protein=20,grams=700)]))
            p.fill('#mealname','Chicken biryani')
            click('cookBatch')
            mobile()
            click('cookMode:g')
            p.fill('#cookYield','2000')
            p.fill('#cookAmount','2100')
            expect(action('cookUse')).to_be_disabled()
            p.fill('#cookAmount','400')
            expect(p.locator('#cookPortion')).to_contain_text('560 kcal')
            expect(p.locator('#cookPortion')).to_contain_text('≥40 g')
            click('cookUse')
            assert diary()['meals']==[]
            rec,=diary()['recipes']
            assert rec['yield']==2000 and rec['mode']=='g' and 'thumb' not in rec and 'date' not in rec
            assert rec['items'][0]['carbsExcludeFibre'] is True
            assert 'carbs' not in rec['items'][1]
            click('commit')
            meal,=diary()['meals']
            assert meal['thumb']==THUMB
            assert [v['kcal'] for v in meal['items']]==[400,160]
            assert p.evaluate('widget.carbs==40&&widget.partial.carbs&&widget.protein==24')
            print('Passed cooked weight, invalid portion, individual scaling, partial carbs and photo preservation.')

            p.reload()
            click('saved')
            click('cookBook')
            click('cookOpen:'+rec['id'])
            click('cookMode:servings')
            p.fill('#cookYield','4')
            p.fill('#cookAmount','1')
            expect(p.locator('#cookPortion')).to_contain_text('700 kcal')
            click('cookItem:1')
            p.fill('#cookTimes','0.5')
            click('cookInclude')
            expect(p.locator('#cookPortion')).to_contain_text('600 kcal')
            click('cookSave')
            assert len(diary()['meals'])==1 and len(diary()['recipes'])==1
            click('cookOpen:'+rec['id'])
            click('cookFraction:0.5')
            click('cookUse')
            expect(action('commit')).to_be_visible()
            click('commit')
            assert [v['kcal'] for v in diary()['meals'][1]['items']]==[1000,200]
            assert [v['kcal'] for v in diary()['meals'][0]['items']]==[400,160]
            print('Passed editing, per-serving recipe reuse and previous meal independence.')

            click('meal:'+meal['id'])
            click('cookPin')
            p.fill('#cookStore','Cafe & Co')
            p.fill('#cookStreet','Square One')
            p.fill('#cookOrderName','Biryani special')
            click('cookStoreSave')
            pin,=diary()['places']
            assert pin['branch']=='Square One' and pin['name']=='Cafe & Co'
            order,=pin['orders']
            assert 'thumb' not in order and 'date' not in order and order['name']=='Biryani special'
            p.reload()
            click('restaurant')
            click('cookSpot:'+pin['id'])
            click('cookOrder0')
            expect(p.locator('#place')).to_have_value('Cafe & Co')
            expect(p.locator('#locationLine')).to_have_text('Square One')
            assert len(diary()['meals'])==2
            p.reload()
            click('saved')
            click('cookSpots')
            click('cookSpot:'+pin['id'])
            click('cookRemoveOrder0')
            click('yes')
            assert diary()['places'][0]['orders']==[]
            click('cookUnpin')
            click('yes')
            assert diary()['places']==[] and len(diary()['meals'])==2
            mobile()
            print('Passed branch and saved order reuse, removing a single order and unpinning.')

            p.reload()
            click('saved')
            click('cookBook')
            click('cookOpen:'+rec['id'])
            click('cookForget')
            click('yes')
            assert diary()['recipes']==[] and len(diary()['meals'])==2
            click('cookNew')
            p.fill('#cookName','Yogurt bowls')
            click('cookFind')
            p.fill('#cookQuery','Greek yogurt')
            click('cookPick:0')
            p.fill('#cookTimes','2')
            click('cookInclude')
            click('cookSave')
            assert diary()['recipes'][0]['name']=='Yogurt bowls' and len(diary()['meals'])==2
            mobile()
            print('Passed recipe deletion, new recipe search and ingredient amount.')
        except Exception:
            print(p.inner_text('body')[:1100],errors)
            raise
        finally:
            browser.close()


if __name__=='__main__':
    run()

