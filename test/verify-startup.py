"""Exercise two saved shows across app releases, partial downloads and local removal."""
import os, socket, subprocess, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import unlock, admin, uuid

base = Path(__file__).resolve().parents[1]
def shot(p, name, selector):
    if os.getenv('B2L_TEST_SHOTS'):
        p.locator(selector).first.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))

def fixture(title):
    seed=next(s for s in admin() if s['slug']=='milan-2027')
    seed.pop('survey',None)
    return admin('save',dict(seed,slug='launch-'+uuid.uuid4().hex,title=title,version=0,
        modules=dict(checkin=False,badge=False,basket=True,analytics=True),
        attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))

def slots(s):
    return admin('display-status&show='+s['slug'])['slots']['used']

def connect(p,s):
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').click()
    expect(p.locator('#deviceNumber')).to_have_text('1',timeout=30000)
    assert p.evaluate('key')==s['showId']

def run(url, tmp):
    a,b=fixture('Chicago Design Week'),fixture('New York Interiors')
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(channel='chrome',headless=True)
        ctx=browser.new_context(viewport=dict(width=1280,height=760),has_touch=True)
        mobile=browser.new_context(**playwright.devices['Pixel 7'])
        phone=mobile.new_page()
        phone.set_default_timeout(16000)
        mobile_show=fixture('Mobile demo')
        phone.goto(url)
        connect(phone,mobile_show)
        old_mobile=phone.evaluate('shellRevision')
        mobile_show=admin('save',dict(mobile_show,headline='Only on request'))
        p=ctx.new_page()
        p.set_default_timeout(12000)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.goto(url)
        connect(p,a)
        p.reload()
        p.locator('#enterCode').tap()
        connect(p,b)
        before=p.evaluate('shellRevision')
        assert p.evaluate('BoothSync.updateOnStart()') is True
        a=admin('save',dict(a,headline='Fresh A'))
        b=admin('save',dict(b,headline='Fresh B'))
        (tmp/'new').touch()
        p.goto(url)
        expect(p.locator('#updateRing')).to_be_visible()
        shot(p,'startup-check','.pairCard')
        expect(p.locator('#startShow')).to_be_enabled()
        current=p.evaluate('shellRevision')
        assert current!=before
        expect(p.locator('.appVersion')).to_contain_text('v'+before.split('-')[-1]+' → v'+current.split('-')[-1])
        for s in (a,b):
            expect(p.locator('.savedShows label').filter(has_text=s['title'])).to_contain_text('v1 → v2')
            assert p.evaluate('async slug=>(await BoothSync.catalog(slug)).headline',s['showId'])==s['headline']
        shot(p,'startup-updated','.pairCard')
        actions=p.locator('.chooserActions button')
        expect(actions).to_have_text(['Enter new code','Update','Next'])
        expect(p.locator('#updateShows')).to_be_disabled()
        for w,h in [(320,640),(390,844),(650,360),(800,420),(1080,1920),(1920,1080),(3840,2160),(1280,760)]:
            p.set_viewport_size(dict(width=w,height=h))
            bounds=p.locator('.removeSaved').last.bounding_box()
            assert bounds['y']+bounds['height'] <= h+1 and bounds['height']>=44, (w,h,bounds)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert actions.evaluate_all('buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth && b.getBoundingClientRect().bottom<=innerHeight)'), (w,h)
            card=p.locator('.pairCard').bounding_box()
            if h>=640:
                center=(card['y']+card['height']/2)/h
                assert 0.39<center<0.49, (w,h,center)
            if w>1000: assert p.locator('.savedRow').first.bounding_box()['height']<=58
        p.add_init_script('''window.ringSeen=false;new MutationObserver(() => {
          if(document.querySelector('#updateRing:not([hidden])')) window.ringSeen=true;
        }).observe(document,{attributes:true,childList:true,subtree:true})''')
        p.reload()
        expect(p.locator('#startShow')).to_be_enabled()
        expect(p.locator('.savedShows label')).to_have_count(2)
        assert not p.evaluate('window.ringSeen')
        expect(p.locator('#refreshShow, .chooser .removeShow')).to_have_count(0)
        expect(p.locator('.appVersion')).to_have_text('App v'+current.split('-')[-1])
        shot(p,'startup-current','.pairCard')
        print('PASS automatic app activation, responsive chooser and two independent catalog updates',flush=True)
        p.locator('#updateOnStart').uncheck()
        expect(p.locator('#updateShows')).to_be_enabled()
        ctx.set_offline(True)
        expect(p.locator('#updateShows')).to_be_disabled()
        ctx.set_offline(False)
        expect(p.locator('#updateShows')).to_be_enabled()
        p.locator('.savedShows label').filter(has_text=a['title']).tap()
        shot(p,'startup-manual','.pairCard')
        shot(p,'startup-position','#pair')
        # Even a browser-initiated worker upgrade should respect a disabled startup update.
        assert phone.evaluate('BoothSync.updateOnStart()') is False
        phone.evaluate('''async()=>{const reg=await navigator.serviceWorker.ready;
          await reg.update(); if(reg.installing) await new Promise(resolve=>{
            const w=reg.installing;w.addEventListener("statechange",()=>{if(w.state==="activated") resolve()});
          })}''')
        phone.reload()
        expect(phone.locator('#updateOnStart')).not_to_be_checked()
        assert phone.evaluate('shellRevision')==old_mobile
        expect(phone.locator('.savedRow .syncVersion')).to_have_text('v1')
        phone.locator('#startShow').tap()
        expect(phone.locator('#displayInfo')).to_have_text('#1 · v1')
        phone.reload()
        phone.locator('#autoLaunch').check()
        phone.wait_for_function('()=>BoothSync.autoStart()')
        phone.reload()
        expect(phone.locator('#startShow')).to_contain_text('Next ·')
        phone.locator('#updateShows').tap()
        expect(phone.locator('.savedRow .syncVersion')).to_have_text('v1 → v2',timeout=18000)
        assert phone.evaluate('shellRevision')==current
        expect(phone.locator('#startShow')).to_have_text('Next')
        expect(phone.locator('#updateOnStart')).not_to_be_checked()
        expect(phone.locator('#updateShows')).to_be_enabled()
        phone.locator('#autoLaunch').uncheck()
        phone.locator('#updateOnStart').check()
        phone.wait_for_function('()=>BoothSync.updateOnStart()')
        expect(phone.locator('#updateShows')).to_be_disabled()
        mobile.set_offline(True)
        phone.reload()
        expect(phone.locator('#updateOnStart')).to_be_checked()
        mobile_show=admin('save',dict(mobile_show,headline='Back online'))
        mobile.set_offline(False)
        expect(phone.locator('.savedRow .syncVersion')).to_have_text('v2 → v3')
        print('PASS mobile preference, saved app, opt-in, upgrade and reconnect',flush=True)
        mobile.close()
        a=admin('save',dict(a,headline='Newest A'))
        b=admin('save',dict(b,headline='Newest B'))
        (tmp/'fail').write_text(a['showId'])
        p.locator('#updateShows').tap()
        expect(p.locator('#updateShows')).to_be_disabled()
        expect(p.locator('#updateRing')).to_be_visible()
        expect(p.locator('.savedShows label').filter(has_text=a['title'])).to_contain_text('Using saved version')
        expect(p.locator('.savedShows label').filter(has_text=b['title'])).to_contain_text('v2 → v3')
        assert p.evaluate('async slug=>(await BoothSync.catalog(slug)).version',a['showId'])==2
        expect(p.locator('.savedShows label:has(:checked)')).to_contain_text(a['title'])
        expect(p.locator('#updateShows')).to_be_enabled()
        assert p.evaluate('BoothSync.updateOnStart()') is False
        (tmp/'fail').write_text('')
        p.locator('#updateShows').tap()
        expect(p.locator('.savedShows label').filter(has_text=a['title'])).to_contain_text('v2 → v3')
        expect(p.locator('#updateShows')).to_be_enabled()
        p.locator('#updateOnStart').check()
        p.wait_for_function('()=>BoothSync.updateOnStart()')
        expect(p.locator('#updateShows')).to_be_disabled()
        print('PASS manual update of all shows, selection, fallback and retry',flush=True)
        p.locator('.savedShows label').filter(has_text=b['title']).tap()
        remove_a=p.locator('.savedRow').filter(has_text=a['title']).locator('.removeSaved')
        remove_a.tap()
        expect(p.locator('#removeDialog')).to_contain_text(a['title'])
        expect(p.locator('#removeDialog')).to_contain_text('Are you sure')
        shot(p,'remove-confirm','#removeDialog')
        p.locator('#removeDialog .outline').tap()
        expect(p.locator('#removeDialog')).to_have_count(0)
        assert slots(a)==slots(b)==1
        expect(p.locator('.savedShows label:has(:checked)')).to_contain_text(b['title'])
        remove_a.tap()
        p.locator('#confirmRemove').tap()
        # The selected show cannot authorize removal of another one.
        p.locator('#staffGate').wait_for()
        p.keyboard.type(b['showCode'])
        p.keyboard.press('Enter')
        expect(p.locator('#staffGate [role=status]')).to_contain_text('Incorrect')
        assert slots(a)==slots(b)==1
        unlock(p,a)
        expect(p.locator('.savedShows label')).to_have_count(1)
        assert not p.evaluate('slug=>BoothSync.staff(slug)',a['showId'])
        assert slots(a)==0 and slots(b)==1
        assert not p.evaluate('slug=>BoothSync.catalog(slug)',a['showId'])
        assert not p.evaluate('slug=>caches.has(BoothSync.cacheName(slug))',a['showId'])
        assert p.evaluate('slug=>caches.has(BoothSync.cacheName(slug))',b['showId'])
        print('PASS failed check isolated, cancel, release only the chosen slot and cache',flush=True)
        p.locator('#startShow').tap()
        expect(p.locator('#deviceNumber')).to_have_text('1')
        assert p.evaluate('key')==b['showId']
        expect(p.locator('#displayInfo')).to_have_text('#1 · v3')
        assert p.locator('#displayInfo').evaluate('el=>getComputedStyle(el).pointerEvents==="none"')
        shot(p,'device-info','#displayInfo')
        ctx.set_offline(True)
        p.evaluate("""async()=>{const ts=Date.now();await BoothSync.save([{
          id:crypto.randomUUID(),device:device.uuid,slug:key,kind:'contact',email:'qa@example.invalid',
          consent:true,ts,start:ts,tracking:false,views:[],requested:[]}])}""")
        p.keyboard.press('Control+Alt+s')
        unlock(p,b)
        expect(p.locator('#modal')).to_be_visible()
        expect(p.locator('#displayInfo:popover-open')).to_be_visible()
        p.locator('#removeShow').tap()
        p.locator('#confirmRemove').tap()
        expect(p.locator('#removeDialog .error')).to_contain_text('waiting to send')
        assert p.evaluate('async()=> (await BoothSync.queue(key)).leads')==1
        ctx.set_offline(False)
        expect(p.locator('.displayConnection span')).to_have_text('Connected',timeout=22000)
        p.wait_for_function('async()=> (await BoothSync.queue(key)).leads===0',timeout=22000)
        assert p.evaluate('async()=> (await BoothSync.queue(key)).leads')==0
        assert len(admin('visits&show='+b['slug']))==1
        ctx.set_offline(True)
        p.locator('#confirmRemove').tap()
        expect(p.locator('#pairCode')).to_be_visible()
        assert slots(b)==1
        ctx.set_offline(False)
        # Wait for the real online listener to retire the queued release.
        for _ in range(60):
            if slots(b)==0: break
            p.wait_for_timeout(100)
        assert slots(b)==0 and len(admin('visits&show='+b['slug']))==1
        for idx,title in enumerate(['Chicago Design Week','New York Interiors','Milan Design Week 2027']):
            connect(p,fixture(title))
            p.goto(url)
            expect(p.locator('#startShow')).to_be_enabled()
            if idx<2: p.locator('#enterCode').tap()
        expect(p.locator('.savedRow')).to_have_count(3)
        shot(p,'startup-three','.pairCard')
        shot(p,'startup-three-full','#pair')
        p.set_viewport_size(dict(width=390,height=844))
        shot(p,'startup-mobile','.pairCard')
        shot(p,'startup-mobile-full','#pair')
        assert not errors, errors
        browser.close()
        print('PASS unsent lead protected, offline removal, deferred release and server data retained')

# A test-only temporary host serves an older shell first. No edits to the real kiosk.
with tempfile.TemporaryDirectory() as folder:
    tmp=Path(folder)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    (tmp/'router.php').write_text("""<?php
    $p=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH);
    if($p==='/app/sw.js' || $p==='/app/boot.js') {
        $script=file_get_contents($_SERVER['DOCUMENT_ROOT'].$p);
        if(!file_exists(__DIR__.'/new'))
            $script=preg_replace('/(display-shell-|display-)([0-9]+)/','${1}60',$script);
        header('Content-Type: application/javascript');
        header('Cache-Control: no-cache');
        echo $script;
        return true;
    }
    if($p==='/app/manifest.webmanifest' && file_exists(__DIR__.'/new')) usleep(450000);
    if(($_GET['op'] ?? '')==='kiosk' && ($_GET['show'] ?? '')===@file_get_contents(__DIR__.'/fail')) {
        http_response_code(503); echo '{}'; return true;
    }
    return require $_SERVER['DOCUMENT_ROOT'].'/devp/router.php';
    """)
    with subprocess.Popen(['php','-d','disable_functions=mail,curl_init','-S',f'127.0.0.1:{port}',
        '-t',str(base/'code'),str(tmp/'router.php')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
        creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),env=dict(os.environ,B2L_TEST='1')) as php:
        try:
            time.sleep(.5)
            assert php.poll() is None
            run(f'http://127.0.0.1:{port}/app/',tmp)
        finally:
            php.terminate()
