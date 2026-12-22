'''Staff show code on a dedicated test show, including offline use after rotation.'''
from playwright.sync_api import sync_playwright, expect
from client import admin, unlock, uuid, URL

seed=next(x for x in admin() if x['slug']=='milan-2027')
seed.pop('survey',None)
s=admin('save',dict(seed,slug='staff-'+uuid.uuid4().hex,title='Staff access test',version=0,
    modules=dict(checkin=False,badge=False,basket=True,analytics=True),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))

def rotate(previous):
    return admin('new-code',dict(slug=s['slug'],previous=previous))['showCode']

with sync_playwright() as runtime:
    browser=runtime.chromium.launch(channel='chrome',headless=True)
    ctx=browser.new_context(has_touch=True,viewport=dict(width=1366,height=768))
    p=ctx.new_page()
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').click()
    expect(p.locator('#deviceNumber')).to_have_text('1',timeout=30000)
    assert p.evaluate('async()=>!show.showCode && !device.showCode && !((await BoothSync.catalog(key)).showCode)')
    assert p.evaluate('async()=>Object.keys(await BoothSync.staff(key)).sort()')==['proof','revision']
    initial=p.evaluate('async()=>(await BoothSync.staff(key)).revision')
    gate=p.locator('#staffGate')
    p.mouse.move(18,18)
    p.mouse.down()
    gate.wait_for(state='visible')
    p.mouse.up()
    for w,h in [(320,540),(640,360),(780,1140),(1366,768)]:
        p.set_viewport_size(dict(width=w,height=h))
        for selector in ['.primary','[data-digit="Delete"]']:
            bounds=gate.locator(selector).bounding_box()
            assert bounds['x']+bounds['width']<=w and bounds['y']+bounds['height']<=h, (w,h,bounds)
    for digit in s['showCode']:
        gate.locator('[data-digit="'+digit+'"]').tap()
    expect(gate.locator('output')).to_have_text('●'*6)
    gate.locator('.primary').tap()
    expect(p.locator('#changeShow')).to_be_enabled()
    p.keyboard.press('Escape')
    expect(p.locator('#modal')).not_to_be_visible()
    fresh=rotate(s['showCode'])
    # No catalog update. A routine status report alone must refresh offline access.
    p.evaluate('()=>reportStatus()')
    p.wait_for_function('async rev=>(await BoothSync.staff(key))?.revision!==rev && !!(await BoothSync.staff(key))',arg=initial)
    assert p.evaluate('show.version')==s['version']
    ctx.set_offline(True)
    p.wait_for_function('()=>!syncing && !checking')
    p.keyboard.press('F4')
    gate.wait_for()
    p.keyboard.type(s['showCode'])
    p.keyboard.press('Enter')
    expect(gate.locator('[role=status]')).to_contain_text('Incorrect')
    assert p.locator('#startShow').count()==0
    unlock(p,dict(showCode=fresh.lower()))
    p.locator('#startShow').tap()
    expect(p.locator('#deviceNumber')).to_have_text('1')
    print('PASS hold, touch keypad, masked code, sync without content update, old code rejected and new code offline')
    ctx.set_offline(False)
    latest=rotate(fresh)
    p.keyboard.press('Control+Alt+s')
    unlock(p,dict(showCode=latest))
    expect(p.locator('#changeShow')).to_be_enabled()
    p.keyboard.press('Escape')
    ctx.set_offline(True)
    p.keyboard.press('Control+Alt+s')
    gate.wait_for()
    for i in range(5):
        p.keyboard.type(fresh)
        p.keyboard.press('Enter')
        expect(gate.locator('[role=status]')).to_contain_text('Too many' if i==4 else 'Incorrect')
    p.keyboard.press('Escape')
    expect(gate).to_have_count(0)
    p.keyboard.press('Control+Alt+s')
    gate.wait_for()
    p.keyboard.type(latest)
    p.keyboard.press('Enter')
    expect(gate.locator('[role=status]')).to_contain_text('Too many')
    assert p.locator('#changeShow').count()==0
    assert not errors,errors
    browser.close()
    print('PASS online code rotation and per-show cooldown across dialog reopen')
