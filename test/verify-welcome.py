'''Check entrance choices and compact display number in isolated Chrome.'''
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import admin, uuid, URL

seed=next(x for x in admin() if x['slug']=='milan-2027')
seed.pop('survey',None)
s=admin('save',dict(seed,slug='welcome-'+uuid.uuid4().hex,title='Chicago Design Week',booth='C-18',
    company='Northline',headline='Explore our lighting',accent='#72d9cd',
    version=0,modules=dict(checkin=False,badge=False,basket=True,analytics=True),
    branding=dict(background='#112437',ink='#f9f9f0',button='#72d9cd',logo='',layout='spotlight',
        headingFont='inter',subtitleFont='inter',bodyFont='inter',customFonts=[],backgroundMediaId='demo-2'),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))

def shot(name):
    if os.getenv('B2L_TEST_SHOTS'):
        p.wait_for_timeout(250)
        p.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    ctx=browser.new_context(has_touch=True,viewport=dict(width=1280,height=760))
    p=ctx.new_page()
    errors=[]
    p.on('pageerror',lambda error: errors.append(str(error)))
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').tap()
    expect(p.locator('#displayInfo')).to_have_text('#1 · v1',timeout=30000)
    expect(p.locator('.entryChoices button')).to_have_count(3)
    p.wait_for_function('document.querySelector(".cover img")?.naturalWidth>0')
    p.evaluate('document.fonts.ready')
    for look in ['spotlight','studio','gallery']:
        p.evaluate('look=>document.querySelector(".kiosk").dataset.look=look',look)
        for w,h in [(2560,1440),(1920,1080),(1366,768),(1280,760),(1024,768),(800,650),
                    (768,1024),(720,360),(390,844),(360,740),(320,620)]:
            p.set_viewport_size(dict(width=w,height=h))
            rects=p.locator('.entryChoices button').evaluate_all('''buttons=>buttons.map(b=>{
              const r=b.getBoundingClientRect();
              return [r.top,r.bottom,r.left,r.right,b.clientWidth,b.scrollWidth]})''')
            if look=='spotlight' and w in (1366,390): shot('welcome-'+str(w))
            rows=len(set(r[0] for r in rects))
            assert rows in (1,3) and (w<1024 or rows==1),(look,w,rects)
            assert all(0<=l<r<=w+1 and scroll<=width+1 for t,b,l,r,width,scroll in rects),(look,w,rects)
            if look=='spotlight': assert all(0<=t<b<=h+1 for t,b,*_ in rects),(w,rects)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(look,w)
            b=p.locator('#displayInfo').bounding_box()
            assert b['width']<90 and 0<=w-b['x']-b['width']<12 and 0<=h-b['y']-b['height']<12,b
    p.set_viewport_size(dict(width=1280,height=760))
    p.locator('[data-act="begin:products"]').tap()
    p.locator('.groupName').first.tap()
    p.get_by_role('button',name='Open Linea Armchair',exact=True).tap()
    expect(p.locator('#modal')).to_be_visible()
    expect(p.locator('#displayInfo:popover-open')).to_be_visible()
    assert not errors,errors
    browser.close()
    print('PASS 33 entrance layouts, compact display label and product dialog')
