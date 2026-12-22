'''Check the touch catalog filters, the basket and checkout without sending mail.'''
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import unlock, admin, uuid, URL

seed=next(x for x in admin() if x['slug']=='milan-2027')
seed.pop('survey',None)
seed['collections'][0]['items'].append('demo-3')
seed['media'].append(dict(seed['media'][3],id='uncov',cover='',title='Specifications'))
s=admin('save',dict(seed,slug='media-'+uuid.uuid4().hex,title='Milan Design Week 2027',home='media',
    version=0,modules=dict(checkin=False,badge=False,basket=True,analytics=True),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))

def shot(name,selector=None):
    if os.getenv('B2L_TEST_SHOTS'):
        p.wait_for_timeout(200)
        target=p.locator(selector).first if selector else p
        target.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))

def check_filters():
    p.locator('.catalogBar').evaluate('e=>Promise.allSettled(e.getAnimations({subtree:true}).map(a=>a.finished))')
    controls=p.locator('.catalogBar .catalogFilter').evaluate_all('''buttons=>buttons.slice(0,2).map(b=>{
        const s=getComputedStyle(b);
        return [b.textContent,b.offsetWidth,b.offsetHeight,s.font,s.letterSpacing,s.backgroundColor,
                s.color,s.border,s.borderRadius,s.boxShadow];
    })''')
    assert len(controls)==2 and controls[0][0]=='ALL' and controls[0]==controls[1],controls
    assert p.locator('.collectionChip img').first.evaluate('''img=>{
        const box=img.getBoundingClientRect(),button=img.closest('button').getBoundingClientRect();
        const row=img.closest('.collectionOptions').getBoundingClientRect();
        const overhang=Math.min(12, Math.max(6, innerWidth*.0075));
        const close=(a,b)=>Math.abs(a-b)<.05;
        return close(box.width,44+2*overhang-4) && close(box.width,box.height) &&
               close(button.left-box.left,overhang-2) && close(button.top-box.top,overhang-2) &&
               close(box.bottom-button.bottom,overhang-2) && box.top>=row.top && box.bottom<=row.bottom;
    }''')

def act(key):
    p.locator('[data-act="'+key+'"]').first.tap()

def media(kind, count):
    act('mediaType:'+kind)
    expect(p.locator('.mediaCards article')).to_have_count(count)
    expect(p.locator('.mediaFormats [aria-pressed="true"]')).to_have_attribute('data-act','mediaType:'+kind)

with sync_playwright() as runtime:
    browser=runtime.chromium.launch(channel='chrome',headless=True)
    ctx=browser.new_context(has_touch=True,viewport=dict(width=1366,height=768))
    p=ctx.new_page()
    p.set_default_timeout(6500)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').click()
    expect(p.locator('#deviceNumber')).to_have_text('1',timeout=30000)
    ctx.set_offline(True)
    p.wait_for_function('()=>!syncing && !checking')
    p.keyboard.press('F4')
    expect(p.locator('#staffGate')).to_be_visible()
    shot('staff-code','#staffGate')
    p.locator('#staffGate .outline').tap()
    expect(p.locator('#staffGate')).to_have_count(0)
    assert p.locator('#startShow').count()==0
    p.keyboard.press('F4')
    unlock(p,s)
    expect(p.locator('#startShow')).to_be_enabled()
    p.locator('#startShow').tap()
    expect(p.locator('#deviceNumber')).to_have_text('1')
    act('begin:gallery')
    expect(p.locator('.mediaFormats button')).to_have_text(['ALL','IMG','VID','PDF'])
    media('all',7)
    shot('media-all')
    for w,h in [(320,620),(390,844),(720,360),(820,1180),(2560,1440),(1366,768)]:
        p.set_viewport_size(dict(width=w,height=h))
        check_filters()
        bounds=p.locator('.mediaFormats').bounding_box()
        cats=p.locator('.categories').bounding_box()
        assert abs((cats['y']+cats['height']/2)-(bounds['y']+bounds['height']/2))<1,(w,cats,bounds)
        assert cats['x']+cats['width']<=bounds['x'] and bounds['width']<240,(w,cats,bounds)
        expect(p.locator('.categories button').first).to_have_text('ALL')
        assert bounds['x']>=0 and bounds['x']+bounds['width']<=w+1,(w,bounds)
        assert p.locator('booth-scroll').first.bounding_box()['height']>80,(w,h)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if w==2560 and os.getenv('B2L_TEST_SHOTS'):
            bar=p.locator('.mediaBar').bounding_box()
            bar['y']-=16
            bar['height']+=32
            p.screenshot(clip=bar,path=Path(os.environ['B2L_TEST_SHOTS'])/'media-filters.png')
        if w==390:
            shot('media-portrait')
            all_cats=p.locator('.categories button').first
            x=all_cats.bounding_box()['x']
            options=p.locator('.collectionOptions')
            options.evaluate('el=>el.scrollLeft=el.scrollWidth')
            assert options.evaluate('el=>el.scrollLeft>0') and all_cats.bounding_box()['x']==x
            p.locator('.collectionChip').last.tap()
            expect(p.locator('.collectionChip').last).to_have_attribute('aria-pressed','true')
            all_cats.tap()
            expect(all_cats).to_have_attribute('aria-pressed','true')
            expect(p.locator('.mediaCards article')).to_have_count(7)
    media('video',1)
    act('pick:demo-1')
    p.keyboard.press('F4')
    expect(p.locator('.cartButton b')).to_have_text('1')
    media('pdf',2)
    act('pick:demo-3')
    act('pick:uncov')
    media('image',4)
    act('view:demo-0')
    expect(p.locator('.mediaPager')).to_contain_text('1 / 4')
    p.get_by_role('button',name='Next media item').tap()
    expect(p.locator('#modal h2')).to_have_text('Halo Pendant')
    p.locator('#modal [data-act=close]').tap()
    # A tap above the button on the projecting part of the photo must work too.
    cover=p.locator('.collectionChip img').first.bounding_box()
    p.touchscreen.tap(cover['x']+cover['width']/2,cover['y']+4)
    expect(p.locator('.collectionChip').first).to_have_attribute('aria-pressed','true')
    media('image',2)
    expect(p.locator('[data-act="mediaType:video"]')).to_be_disabled()
    media('pdf',1)
    check_filters()
    shot('media-collection')
    expect(p.locator('.collectionChip[aria-pressed=true]')).to_have_attribute('data-act','category:'+s['collections'][0]['id'])
    p.locator('.categories button').first.tap()
    expect(p.locator('.categories button').first).to_have_attribute('aria-pressed','true')
    expect(p.locator('.mediaFormats [aria-pressed=true]')).to_have_text('PDF')
    expect(p.locator('.mediaCards article')).to_have_count(2)
    media('all',7)
    act('pick:demo-0')
    act('browse:products')
    p.locator('.productCart').first.tap()
    act('basket')
    expect(p.locator('#request')).to_be_hidden()
    expect(p.locator('#basketReview .basketrow')).to_have_count(5)
    expect(p.locator('.basketThumb img')).to_have_count(4)
    expect(p.locator('.basketrow').filter(has_text='Specifications').locator('.basketThumb svg')).to_be_visible()
    for w,h in [(320,620),(720,360),(1080,1920),(1366,768)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(100)
        assert p.locator('#modal').evaluate('el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1'),(w,h)
        if w==720:
            expect(p.locator('.basketItems .scrollRail')).to_be_visible()
            p.locator('.basketItems .scrollRail').press('End')
            assert p.locator('.basketItems .scrollBox').evaluate('el=>el.scrollTop>0')
            expect(p.locator('.basketItems .basketrow').last).to_be_in_viewport()
            expect(p.locator('#basketSend')).to_be_in_viewport()
        if w==1080:shot('basket-tall')
    shot('basket-review','#modal')
    p.locator('#clearBasket').tap()
    p.locator('#cancelClear').tap()
    assert p.evaluate('basket.length===5 && sources.size===5')
    p.locator('#basketSend').tap()
    expect(p.locator('#basketReview')).to_be_hidden()
    expect(p.locator('#basketCount')).to_have_text('5 items')
    shot('basket-send','#modal')
    email=p.locator('#request input[name=email]')
    p.set_viewport_size(dict(width=1080,height=1920))
    expect(p.locator('#request')).to_be_in_viewport()
    email.tap()
    expect(p.locator('.touchKeys')).to_be_visible()
    p.wait_for_timeout(200)
    field,keys=email.bounding_box(),p.locator('.touchKeys').bounding_box()
    assert field['y']+field['height']<=keys['y'] and keys['y']+keys['height']<1920
    email.fill('test@example.invalid')
    p.locator('.touchKeys [data-key=done]').tap()
    p.set_viewport_size(dict(width=1366,height=768))
    p.locator('#editBasket').tap()
    p.locator('[data-remove=uncov]').tap()
    p.locator('#basketSend').tap()
    expect(email).to_have_value('test@example.invalid')
    expect(p.locator('#basketCount')).to_have_text('4 items')
    p.locator('#backToBasket').tap()
    p.locator('#clearBasket').tap()
    p.locator('#confirmClear').tap()
    expect(p.locator('#modal')).not_to_be_visible()
    assert p.evaluate('!basket.length && !sources.size && !!session')
    expect(p.locator('.cartButton b')).to_have_count(0)
    expect(p.locator('.productCart').first).to_have_attribute('aria-pressed','false')
    act('browse:gallery')
    media('video',1)
    act('pick:demo-1')
    act('basket')
    p.locator('#basketSend').tap()
    expect(email).to_have_value('')
    email.fill('person@example.invalid')
    email.blur()
    p.locator('#request input[name=consent]').check()
    p.locator('#request .primary').tap()
    expect(p.locator('[data-act="begin:gallery"]')).to_be_visible()
    assert p.evaluate('!basket.length && !sources.size && !session')
    act('begin:gallery')
    expect(p.locator('.mediaFormats [aria-pressed=true]')).to_have_text('ALL')
    assert not errors,errors
    print('PASS offline F4 on welcome, visit protection, media filters, collections, paging, basket and checkout')
    editor=browser.new_context(has_touch=True,viewport=dict(width=1366,height=830))
    assert editor.request.post(URL+'api.php?op=login',headers={'X-Studio':'1'},
        data=(Path(__file__).parent/'data'/'runner.json').read_text()).ok
    p=editor.new_page()
    p.set_default_timeout(9000)
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(URL+'studio.php?show='+s['slug']+'&page=media')
    expect(p.locator('#tabs button').first).to_contain_text('All')
    expect(p.locator('#tabs button').first).not_to_contain_text('All media')
    act('preview')
    act('begin:gallery')
    media('image',4)
    act('pick:demo-0')
    act('basket')
    p.locator('#basketSend').click()
    expect(p.locator('#basketCount')).to_have_text('1 item')
    p.locator('#editBasket').click()
    p.locator('#clearBasket').click()
    p.locator('#confirmClear').click()
    assert p.evaluate('!basket.length && !sources.size && !!session')
    assert not errors,errors
    print('PASS editor All label, filters in preview and basket editing')
    browser.close()
