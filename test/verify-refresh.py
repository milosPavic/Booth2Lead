"""Check a manual update in a new Chrome profile against the test server."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect
from client import unlock, admin, URL, uuid

seed=next(x for x in admin() if x['slug']=='milan-2027')
seed.pop('survey',None)
s=admin('save',dict(seed,slug='refresh-'+uuid.uuid4().hex,title='Design Week',
    version=0,modules=dict(checkin=False,badge=False,basket=True,analytics=True),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))

def shot(name,selector):
    if os.getenv('B2L_TEST_SHOTS'):
        p.locator(selector).first.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    c=browser.new_context(has_touch=True,viewport=dict(width=1280,height=760))
    p=c.new_page()
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(9000)
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').click()
    expect(p.locator('#deviceNumber')).to_have_text('1',timeout=35000)
    station=p.evaluate('device.uuid')
    show_url=p.url
    p.reload()
    p.locator('#autoLaunch').check()
    p.wait_for_function('()=>BoothSync.autoStart()')
    p.reload()
    expect(p.locator('#startShow')).to_contain_text('Next ·')
    c.set_offline(True)
    p.reload()
    expect(p.locator('#startShow')).to_be_enabled()
    expect(p.locator('#updateRing')).to_be_hidden()
    p.locator('#autoLaunch').uncheck()
    p.wait_for_function('async()=>!(await BoothSync.autoStart())')
    c.set_offline(False)
    s=admin('save',dict(s,title='Chicago Design Week'))
    p.keyboard.press('F5')
    expect(p.locator('.savedShows')).to_contain_text(s['title'])
    expect(p.locator('#startShow')).to_have_text('Next')
    for w,h in [(360,740),(800,420),(1366,768)]:
        p.set_viewport_size(dict(width=w,height=h))
        b=p.locator('#startShow').bounding_box()
        assert b['x']+b['width']<=w and b['y']+b['height']<=h, (w,h,b)
    shot('refresh-start','.pairCard')
    p.locator('#startShow').tap()
    expect(p.locator('#deviceNumber')).to_have_text('1')
    assert p.url==show_url and p.evaluate('device.uuid')==station
    p.keyboard.press('Control+Alt+s')
    unlock(p,s)
    expect(p.locator('#refreshApp')).to_be_enabled()
    shot('refresh-staff','#modal')
    # An explicit staff update also repairs stale files with an unchanged build number.
    p.evaluate("""async()=>{
      const shell=(await caches.keys()).find(k=>k.startsWith('b2l-display-shell-'));
      const css = new URL('app/app.css',document.baseURI);
      await (await caches.open(shell)).put(css,new Response('body{--stale:yes}',{headers:{'Content-Type':'text/css'}}));
    }""")
    s=admin('save',dict(s,title='Design Week 2027'))
    with p.expect_navigation(wait_until='load',timeout=30000):
        p.locator('#refreshApp').tap()
    expect(p.locator('#deviceNumber')).to_have_text('1')
    assert p.url==show_url and p.evaluate('device.uuid')==station and p.evaluate('show.title')==s['title']
    assert p.evaluate("getComputedStyle(document.body).getPropertyValue('--stale')")==''
    p.locator('[data-act="begin:games"]').tap()
    p.keyboard.press('Control+Alt+s')
    assert p.locator('#refreshApp,#refreshShow').count()==0
    # F5 pulls only the current show's catalog. The same visit, basket and game survive.
    def sync():
        route=p.url
        p.keyboard.press('F5')
        expect(p.locator('#notice')).to_contain_text('Show v'+str(s['version'])+' synced',timeout=15000)
        assert route.startswith(show_url+'?page=') and p.url==route and p.evaluate('device.uuid')==station, (route,p.url)
        assert p.evaluate('session === window.originalVisit && show.version')==s['version']
    p.evaluate('window.originalVisit=session; void 0')
    p.locator('[data-act="browse:products"]').tap()
    # A touch in blank space followed by a hardware key used to outline the
    # whole viewport even when there was nothing to scroll.
    area=p.locator('.catalogPane .scrollBox')
    bounds=area.bounding_box()
    area.tap(position=dict(x=20,y=bounds['height']-28))
    sync()
    shot('refresh-products','.kiosk')
    assert area.evaluate("el=>getComputedStyle(el).outlineStyle==='none'"), 'Catalog focus frame after F5'
    assert p.evaluate("getSelection().isCollapsed")
    assert area.evaluate('el=>el.tabIndex<0')
    p.keyboard.press('Tab')
    expect(area.locator('.openGroup').first).to_be_focused()
    assert p.evaluate("getComputedStyle(document.activeElement).outlineStyle!=='none'")
    cart=p.locator('.productCart').first
    cart.tap()
    expect(cart).to_have_attribute('aria-pressed','true')
    item=p.evaluate('basket[0].slice(1)')
    next(product for product in s['products'] if product['id']==item)['title']='Updated armchair'
    s=admin('save',s)
    sync()
    expect(p.locator('.groupName').first).to_have_text('Updated armchair')
    expect(cart).to_have_attribute('aria-pressed','true')
    p.locator('[data-act="browse:games"]').tap()
    s=admin('save',dict(s,games=dict(s['games'],hands=10)))
    sync()
    expect(p.locator('[data-game=twentyOne]')).to_contain_text('10 hands')
    p.locator('[data-game=puzzle]').tap()
    p.evaluate('''()=>{const el=document.querySelector('[data-piece]');
        window.board=document.querySelector('.jigsawSquare');
        el.click();
        document.querySelector('[data-space="'+el.dataset.piece+'"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));
    }''')
    expect(p.locator('.moveCount')).to_contain_text('1 / 36')
    s=admin('save',dict(s,title='Test F5'))
    sync()
    assert p.evaluate('window.board === document.querySelector(".jigsawSquare")')
    expect(p.locator('.moveCount')).to_contain_text('1 / 36')
    assert p.evaluate('basket[0]')=='@'+item
    # Rules changed for an active game. Save for later without invalidating current progress.
    s=admin('save',dict(s,games=dict(s['games'],levels=dict(puzzle=[dict(score=90,name='Bag')]))))
    p.keyboard.press('F5')
    expect(p.locator('#notice')).to_contain_text('saved for the next visit')
    assert p.evaluate('async()=> (await BoothSync.catalog(key)).version')==s['version']
    assert p.evaluate('show.version')<s['version']
    expect(p.locator('.moveCount')).to_contain_text('1 / 36')
    p.locator('[data-back]').tap()
    p.locator('[data-act=finish]').tap()
    p.wait_for_function('v => show.version === v && session === null',arg=s['version'])
    p.locator('[data-act="begin:games"]').tap()
    expect(p.locator('.gameSummary').first).to_contain_text('Bag')
    p.locator('[data-game=puzzle]').tap()
    s=admin('save',dict(s,title='Test Alt+F5'))
    def refresh(route):
        with p.expect_navigation(wait_until='load',timeout=30000):
            p.keyboard.press('Alt+F5')
        expect(p.locator('#deviceNumber')).to_have_text('1',timeout=15000)
        assert p.url==show_url+route, (p.url,route,errors)
        assert p.evaluate('device.uuid')==station and p.evaluate('show.title')==s['title']
        assert p.evaluate('sessionStorage.getItem("b2l-refreshed")') is None
    refresh('?page=games&game=puzzle')
    expect(p.locator('.jigsawSquare')).to_be_visible()
    p.locator('[data-back]').tap()
    assert p.url==show_url+'?page=games'
    p.locator('[data-act="browse:gallery"]').tap()
    p.set_viewport_size(dict(width=390,height=620))
    p.locator('[data-act="mediaType:image"]').tap()
    assert p.url==show_url+'?page=media&type=image'
    p.evaluate('window.originalVisit=session; void 0')
    top=area.evaluate('el=>el.scrollTop= Math.min(el.scrollHeight-el.clientHeight,125)')
    assert top>0
    s=admin('save',dict(s,title='Test scroll'))
    sync()
    assert area.evaluate('el=>el.scrollTop')==top
    refresh('?page=media&type=image')
    assert area.evaluate('el=>el.scrollTop')==top
    p.locator('.collectionChip').last.tap()
    group=s['collections'][-1]['id']
    route='?page=media&collection='+group+'&type=image'
    assert p.url==show_url+route
    strip=p.locator('.collectionOptions')
    left=strip.evaluate('el=>el.scrollLeft')
    assert left>0
    refresh(route)
    expect(p.locator('.collectionChip').last).to_have_attribute('aria-pressed','true')
    assert abs(strip.evaluate('el=>el.scrollLeft')-left)<=1
    p.locator('.mediaCards .openGroup').first.tap()
    refresh(route+'&item=demo-5')
    expect(p.locator('#modal .viewer')).to_be_visible()
    p.locator('#modal [data-act=close]').tap()
    assert p.url==show_url+route
    p.locator('[data-act="browse:products"]').tap()
    p.locator('.productCart').first.tap()
    p.locator('.openGroup').first.tap()
    route='?page=product&id='+item
    assert p.url==show_url+route
    detail=p.locator('.productDetail')
    top=detail.evaluate('el=>el.scrollTop= Math.min(el.scrollHeight-el.clientHeight,135)')
    assert top>0
    p.evaluate('window.originalVisit=session; void 0')
    s=admin('save',dict(s,title='Product F5'))
    sync()
    assert detail.evaluate('el=>el.scrollTop')==top
    refresh(route)
    expect(p.locator('.productIntro h1')).to_have_text('Updated armchair')
    assert detail.evaluate('el=>el.scrollTop')==top
    assert p.evaluate('!basket.length && !session.email && !session.badge')
    # If the editor removed the detail, keep the tab and drop its obsolete ID.
    next(product for product in s['products'] if product['id']==item)['visible']=False
    s=admin('save',s)
    refresh('?page=products')
    expect(p.locator('.productDetail')).to_have_count(0)
    # A new check-in setting is respected. Never transfer an address to a fresh visit.
    s=admin('save',dict(s,modules=dict(s['modules'],checkin=True)))
    refresh('')
    assert p.evaluate('session===null')
    p.locator('[data-act="begin:games"]').tap()
    p.locator('#check [data-act=guest]').tap()
    p.locator('[data-game=puzzle]').tap()
    c.set_offline(True)
    p.keyboard.press('F5')
    expect(p.locator('#notice')).to_contain_text('Offline')
    expect(p.locator('.jigsawSquare')).to_be_visible()
    p.reload()
    expect(p.locator('.jigsawSquare')).to_be_visible()
    assert p.url==show_url+'?page=games&game=puzzle'
    p.locator('[data-back]').tap()
    p.locator('[data-act=finish]').tap()
    assert p.url==show_url
    # Even a copied testing URL in a new tab must go through startup.
    p.goto(show_url+'?page=products')
    p.locator('#startShow').tap()
    expect(p.locator('#deviceNumber')).to_have_text('1')
    assert p.evaluate('show.title')==s['title'] and p.evaluate('session===null')
    assert not errors,errors
    browser.close()
    print('PASS F5 in-place sync, basket, game progress, deferred rules, GET routes, Alt+F5, browser reload, scroll, automatic chooser update, staff refresh, auto-start, offline fallback and visitor isolation')
