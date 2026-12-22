'''Exercise the Windows launch hint and the compact visitor cart in a test-only profile.'''
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import admin, uuid, URL

seed=next(x for x in admin() if x['slug']=='milan-2027')
seed.pop('survey',None)
s=admin('save',dict(seed,slug='setup-'+uuid.uuid4().hex,title='Milan Design Week 2027',
    version=0,modules=dict(checkin=False,badge=False,basket=True,analytics=True),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))

def shot(name,selector):
    if os.getenv('B2L_TEST_SHOTS'):
        p.locator(selector).first.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    ctx=browser.new_context(has_touch=True,viewport=dict(width=1280,height=760))
    errors=[]
    p=ctx.new_page()
    p.on('pageerror',lambda error: errors.append(str(error)))
    p.set_default_timeout(9000)
    p.goto(URL+'app/#desktop')
    p.locator('#pairCode').fill(s['showCode'])
    p.evaluate('''async()=>{await worker; const save=BoothSync.storeCatalog;
        BoothSync.storeCatalog=async snapshot=>{await save(snapshot); throw Error('test interruption')};}''')
    p.locator('#pairGo').click()
    expect(p.locator('#pairProgress')).to_contain_text('incomplete',timeout=25000)
    assert p.locator('#openReadyShow').count()==0
    p.reload()
    p.locator('#pairCode').fill(s['showCode'])
    p.evaluate('''async()=>{await worker;
        const shell=(await caches.keys()).find(k=>k.startsWith('b2l-display-shell-'));
        const cache=await caches.open(shell);
        await cache.delete(new URL('app/record.js',document.baseURI));
        const open=caches.open.bind(caches);
        caches.open=async name=>{const c=await open(name);const match=c.match.bind(c);
          c.match=async id=>{await new Promise(r=>setTimeout(r,24));return match(id)};return c};
    }''')
    p.locator('#pairGo').click()
    expect(p.locator('.setupNumbers b')).to_contain_text('%')
    shot('saving-show','.offlineSetup')
    expect(p.locator('#openReadyShow')).to_be_visible(timeout=25000)
    expect(p.locator('.setupNumbers b')).to_have_text('100%')
    assert p.evaluate("async()=>!!await caches.match(new URL('app/record.js',document.baseURI))")
    shot('ready-offline','.offlineSetup')
    for w,h in [(390,844),(720,360),(1280,760)]:
        p.set_viewport_size(dict(width=w,height=h))
        bounds=p.locator('#openReadyShow').bounding_box()
        assert bounds['y']+bounds['height']<=h and bounds['x']>=0, bounds
    ctx.set_offline(True)
    p.locator('#openReadyShow').tap()
    p.locator('[data-act="begin:products"]').tap()
    card=p.locator('.browse article:has(.productCart)').first
    cart=card.locator('.productCart')
    expect(cart).to_have_attribute('aria-pressed','false')
    for look in ['gallery','spotlight','studio']:
        p.evaluate('skin=>document.querySelector(".kiosk").dataset.look=skin',look)
        for w,h in [(390,844),(1280,760)]:
            p.set_viewport_size(dict(width=w,height=h))
            assert card.evaluate('''el=>{
                const b=el.querySelector('.productCart').getBoundingClientRect();
                const text=el.querySelector('.groupName').getBoundingClientRect();
                return b.width>=44 && b.height>=44 && text.right<=b.left && b.bottom<=el.getBoundingClientRect().bottom;
            }'''),look
    shot('product-card','.browse article:has(.productCart)')
    cart.tap()
    expect(cart).to_have_attribute('aria-pressed','true')
    shot('product-selected','.browse article:has(.productCart)')
    cart.tap()
    expect(cart).to_have_attribute('aria-pressed','false')
    # Reopening the launcher is a fresh start, including when offline.
    p.goto(URL+'app/')
    p.locator('#startShow').tap()
    expect(p.locator('#deviceNumber')).to_have_text('1')
    assert p.locator('#openReadyShow').count()==0
    assert not errors,errors
    print('PASS interrupted setup, shell repair, readiness, offline restart and compact basket in three layouts')
    browser.close()
