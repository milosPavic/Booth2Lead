from client import admin, allow_displays, uuid, URL
from playwright.sync_api import sync_playwright, expect
import os
from pathlib import Path
seed = next(s for s in admin() if s['slug']=='milan-2027')
seed.pop('survey',None)
slug='qa-'+uuid.uuid4().hex
show=admin('save',dict(seed,slug=slug,title='Wheel',version=0,home='media',
    games=dict(enabled=True,items=[],match=False,puzzle=False,twentyOne=False,wheel=True,
        levels={'wheel':[dict(score=10,name='Test prize')]}),
    modules=dict(checkin=False,badge=False,basket=True,analytics=True,leaderboard=True),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))
allow_displays(slug,2)
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    for number,(w,h) in enumerate([(1280,720),(390,844)],1):
        c=browser.new_context(has_touch=True,viewport=dict(width=w,height=h))
        p=c.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(8500)
        p.goto(URL+'app/')
        p.locator('#pairCode').fill(show['showCode'])
        p.locator('#pairGo').tap()
        p.get_by_role('button', name='Next', exact=True).tap(timeout=30000)
        expect(p.locator('#deviceNumber')).to_have_text(str(number),timeout=30000)
        p.wait_for_function('!checking && !syncing')
        c.set_offline(True)
        p.locator('[data-act="begin:games"]').first.tap()
        p.locator('[data-game=wheel]').tap()
        button=p.locator('.spinButton')
        expect(button).to_be_visible()
        bounds=button.bounding_box()
        assert bounds['width']>62 and bounds['y']+bounds['height']<h,bounds
        if os.getenv('B2L_TEST_SHOTS'): p.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/('wheel-'+str(w)+'.png'))
        button.tap()
        expect(button).to_be_disabled()
        expect(p.locator('.resultPanel')).to_be_visible()
        log=p.evaluate('session.games[0]')
        assert log['points']==[100,30,60,10,80,40,90,20,70,50][log['segment']]
        expect(p.locator('.resultPrize')).to_contain_text('Test prize')
        p.locator('.resultPanel [data-game=wheel]').tap()
        expect(button).to_be_enabled()
        button.tap()
        p.locator('.gameNav [data-back]').tap()
        expect(p.locator('.gameMenu')).to_be_visible()
        assert not errors,errors
        c.close()
        print('PASS offline spin, score, claim, new game and interrupted round',w,h)
    browser.close()
