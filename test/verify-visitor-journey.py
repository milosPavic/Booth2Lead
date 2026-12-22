"""Use real touch controls from the catalog through offline checkout and server confirmation."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect
from client import admin, allow_displays, uuid, URL

seed=next(s for s in admin() if s['slug']=='milan-2027')
seed.pop('survey',None)
slug='qa-'+uuid.uuid4().hex
options=dict(askName=True, requireConsent=True, offerTracking=True)
show=admin('save',dict(seed,slug=slug,version=0,title='Booth visit',phoneEntry=False,
    modules=dict(checkin=False,badge=False,basket=True,analytics=True),
    contactForms=dict(basket=options,checkin=options),delivery=dict(mode='staff',days=7),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))
allow_displays(slug,4)
errors=[]

def shot(page,name):
    if os.getenv('B2L_TEST_SHOTS'):
        page.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/('journey-'+name+'.png'))

def tap(page,action):
    page.locator('[data-act="'+action+'"]').first.tap()

def connect(browser,number,w,h):
    ctx=browser.new_context(has_touch=True,is_mobile=number!=1,viewport=dict(width=w,height=h))
    p=ctx.new_page()
    p.set_default_timeout(8500)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(show['showCode'])
    p.locator('#pairGo').tap()
    expect(p.locator('#deviceNumber')).to_have_text(str(number),timeout=35000)
    p.wait_for_function('!checking && !syncing')
    ctx.set_offline(True)
    return p

def select_items(p):
    tap(p,'begin:products')
    tap(p,'openProduct:linea')
    tap(p,'pick:@linea')
    tap(p,'view:demo-0')
    p.locator('#modal [data-act="pick:demo-0"]').tap()
    if p.locator('#modal[open]').count():
        p.locator('#modal [data-act=close]').tap()
    tap(p,'basket')
    expect(p.locator('#basketReview .basketrow')).to_have_count(2)
    p.locator('#basketSend').tap()
    expect(p.locator('#basketCount')).to_have_text('2 items')

def visible_control(p, selector):
    # Check before tapping. Locator.tap() can otherwise scroll a clipped control into view.
    target=p.locator(selector)
    expect(target).to_be_visible()
    assert target.evaluate("""el=>{
      const r=el.getBoundingClientRect(), d=el.closest('dialog').getBoundingClientRect();
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return el.contains(hit) && r.left>=d.left-1 && r.right<=d.right+1 && r.top>=d.top-1
          && r.bottom<=d.bottom+1 && r.bottom<=innerHeight+1 && d.right<=innerWidth+1;
    }"""),(p.viewport_size,selector,target.bounding_box())
    return target

def key(p,k):
    visible_control(p,'.touchKeys [data-key="'+k+'"]').tap()

def rotate(p,w,h):
    p.set_viewport_size(dict(width=w,height=h))
    p.wait_for_timeout(140)
    assert p.locator('#modal').evaluate('d=>d.scrollWidth<=d.clientWidth+1')

def send(p,n):
    form=p.locator('#request')
    email='test'+str(n)+'@example.org'
    visible_control(p,'#request [name=email]').tap()
    if n==3:
        for w,h in [(320,568),(568,320),(844,390),(390,844),(667,375)]:
            rotate(p,w,h)
            visible_control(p,'#request [name=email]')
            visible_control(p,'[data-key=next]')
            visible_control(p,'[data-key=done]')
            assert p.evaluate("""()=>{
              const b=document.querySelector('[data-key=done]').getBoundingClientRect();
              const info=document.querySelector('#displayInfo').getBoundingClientRect();
              return b.bottom<=info.top || b.right<=info.left;
            }""")
            if w==568: shot(p,'phone-keys')
    elif n==2:
        rotate(p,1024,768)
        rotate(p,768,1024)
    for k in 'test'+str(n)+'@example':
        key(p,k)
    key(p,'.org')
    expect(form.locator('[name=email]')).to_have_value(email)
    key(p,'next')
    expect(form.locator('[name=name]')).to_be_focused()
    for k in 'Alex':
        key(p,k)
    key(p,'done')
    expect(p.locator('.touchKeys')).to_have_count(0)
    if n==3:
        for w,h in [(320,568),(568,320),(390,844),(667,375)]:
            rotate(p,w,h)
            visible_control(p,'#request button.primary')
            visible_control(p,'#request [name=consent]')
            visible_control(p,'#request [name=tracking]')
            visible_control(p,'#editBasket')
            visible_control(p,'#modal [data-act=close]')
            if w==568: shot(p,'small')
    expect(form.locator('[name=name]')).to_have_value('Alex')
    visible_control(p,'#request input[name=consent]').tap()
    expect(form.locator('[name=tracking]')).not_to_be_checked()
    shot(p,['desktop','tablet','phone'][n-1])
    visible_control(p,'#request button.primary').tap()
    expect(p.locator('[data-act="begin:products"]')).to_be_visible()
    assert p.evaluate('session===null && !statsID && basket.length===0')
    p.wait_for_function("""async()=>{const q=await BoothSync.queue(key);
        return !syncing && q.leads===1 && q.analytics===1}""")
    return email

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    screens=[]
    emails={}
    catalog=None
    for n,(w,h) in enumerate([(1366,768),(768,1024),(390,844)],1):
        p=connect(browser,n,w,h)
        screens.append(p)
        items=p.evaluate("""()=>[show.slug,show.version,show.products.map(x=>x.id),
          show.media.map(x=>x.id),show.contactForms]""")
        if catalog is None: catalog=items
        assert items==catalog and items[0]==show['showId']
        try:
            select_items(p)
            emails[n]=send(p,n)
        except Exception:
            shot(p,'failure')
            raise
        print('PASS offline touch checkout',n,w,h)
    assert not admin('visits&show='+slug)
    for p in screens:
        p.context.set_offline(False)
    for p in screens:
        p.wait_for_function('async()=>!syncing && Object.values(await BoothSync.queue(key)).every(x=>!x)',timeout=25000)
        p.context.set_offline(True)
        p.context.set_offline(False)
    for p in screens:
        for _ in range(100):
            if p.evaluate('!reporting && !syncing && navigator.onLine'): break
            p.wait_for_timeout(100)
        # Model a stale failed request after the worker drained the same outbox.
        p.evaluate('async()=>{uploadError=true;await reportStatus()}')
        for _ in range(100):
            if p.evaluate('!uploadError && dataConfirmed'): break
            p.wait_for_timeout(100)
        assert p.evaluate('!uploadError && dataConfirmed')
    visits=admin('visits&show='+slug)
    assert len(visits)==6 and len({v['id'] for v in visits})==6
    for n,email in emails.items():
        rows=[v for v in visits if v['station']==n]
        contact=next(v for v in rows if v['kind']=='contact')
        anon=next(v for v in rows if v['kind']=='analytics')
        assert contact['email']==email and contact['name']=='Alex' and contact['consent']
        assert not contact['tracking'] and not contact['views'] and not contact['productViews']
        assert not anon['email'] and not anon['name'] and anon['views'] and anon['productViews']
        assert sorted(x['id'] for x in contact['requested'])==['demo-0','linea']
    devices=admin('display-status&show='+slug)['devices']
    assert len(devices)==3 and all(d['drained'] and d['last_lead'] and d['last_analytics']
        and d['leads']==d['analytics']==d['data_error']==0 for d in devices),devices
    assert not errors,errors
    browser.close()
    print('PASS one catalog, three contacts, anonymous visits, server confirmation and reconnect without duplicates')
