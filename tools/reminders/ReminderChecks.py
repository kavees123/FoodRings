"""Exercise local reminder settings with synthetic Android bridge methods.

Requires Python Playwright and a Chromium install. Use CHROME for a custom path.
This tests the interface, not Android alarm delivery.
"""
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'paste'))
from FlowChecks import ASSETS, BRIDGE, ORIGIN

REMINDERS = """
window.askedCount=0;window.grantedAlerts=false;window.localReminderData="";
Object.assign(Android,{
  reminders:()=>localReminderData,
  saveReminders:raw=>{localReminderData=raw;return true},
  reminderAlerts:()=>grantedAlerts,
  reminderPermission:()=>{askedCount++;grantedAlerts=true;frEvent('alerts','')}
});
"""


def run():
    with sync_playwright() as x:
        browser=x.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
        p=browser.new_page(viewport={'width':360,'height':804},is_mobile=True,has_touch=True)
        p.set_default_timeout(3000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.add_init_script(BRIDGE+REMINDERS)

        def route(request):
            name=urlsplit(request.request.url).path.lstrip('/')
            if (request.request.url==ORIGIN+name and '/' not in name
                    and name.endswith(('.html','.css','.js')) and (ASSETS/name).is_file()):
                request.fulfill(path=ASSETS/name)
            else:
                errors.append('Unexpected remote request')
                request.abort()

        p.route('**/*',route)

        def click(action):
            p.click('[data-act="'+action+'"]')

        try:
            p.goto(ORIGIN+'index.html')
            click('settings')
            click('remindOpen')
            assert not p.locator('#remOn0').is_checked()
            assert not p.locator('#remBlocked').is_visible()
            p.locator('#remOn0').check()
            p.locator('#remOn2').check()
            expect(p.locator('#remBlocked')).to_be_visible()
            p.fill('#remAt0','08:05')
            p.select_option('#remHours','2')
            expect(p.locator('#remWindow0')).to_contain_text('6:05')
            click('remindSave')
            expect(p.locator('#remBlocked')).to_be_visible()
            assert p.evaluate('askedCount')==0
            click('remindPermission')
            expect(p.locator('#remBlocked')).not_to_be_visible()
            assert p.evaluate('askedCount')==1
            p.fill('#remAt2','08:05')
            click('remindSave')
            expect(p.locator('#toast')).to_contain_text('different time')
            p.fill('#remAt2','20:00')
            click('remindSave')
            click('remindOpen')
            expect(p.locator('#remAt0')).to_have_value('08:05')
            assert not p.locator('#remOn1').is_checked()
            assert p.locator('#remOn2').is_checked()
            for w in [360,320,415]:
                p.set_viewport_size({'width':w,'height':816})
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            p.locator('#remOn0').uncheck()
            p.locator('#remOn2').uncheck()
            click('remindSave')
            assert p.evaluate('JSON.parse(localReminderData).slots.every(s=>!s.on)')
            assert not errors,errors
            print('Passed missing-meal reminders, permission request, local settings and opt-out.')
        finally:
            browser.close()


if __name__=='__main__':
    run()
