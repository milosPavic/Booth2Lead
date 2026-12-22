'''Run with a test server and Python Playwright. Uses isolated, headless Chrome profiles.'''
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect
from client import unlock, admin, api, uuid, URL, workspace, u, json

seed=next(x for x in admin() if x['slug']=='milan-2027')
seed.pop('survey',None)
# Use the same private upload in both shows to check that scoped media stays offline.
boundary=uuid.uuid4().hex
picture=(Path(__file__).resolve().parent.parent/'code/assets/16.jpg').read_bytes()
payload=('--'+boundary+'\r\nContent-Disposition: form-data; name="media"; filename="test.jpg"\r\nContent-Type: image/jpeg\r\n\r\n').encode()+picture+('\r\n--'+boundary+'--\r\n').encode()
with workspace.open(u.Request(URL+'api.php?op=upload',data=payload,headers={
    'X-Studio':'1','Content-Type':'multipart/form-data; boundary='+boundary})) as response:
    upload=json.load(response)['src']
seed['media'][0]['src']=upload
def show(title,company):
    return admin('save',dict(seed,slug='desktop-'+uuid.uuid4().hex,title=title,company=company,
        version=0,modules=dict(checkin=False,badge=False,basket=True,analytics=True),
        attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))
a=show('Chicago Design Week','Forma Studio')
b=show('New York Interiors','Linea')
def screenshot(p,name):
    if os.getenv('B2L_TEST_SHOTS'):
        p.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))
def connect(p,code):
    p.locator('#pairCode').fill(code)
    p.locator('#pairGo').click()
def visible(p,s,number='1'):
    expect(p.locator('#deviceNumber')).to_have_text(number,timeout=35000)
    assert p.evaluate('key')==s['showId']
    assert p.evaluate('show.company')==s['company']
    p.wait_for_function('document.querySelector("#root img")?.naturalWidth>0')
    assert 'b2lShow='+s['showId'] in p.locator('#root img').first.get_attribute('src')
    asset=p.evaluate('show.media[0].src')
    assert asset.startswith(p.url+upload+'&b2lShow=')
    assert p.evaluate('async url => (await (await fetch(url)).blob()).size',asset)==len(picture)
def menu(p):
    p.reload()
    expect(p.locator('#startShow')).to_be_visible()
def choose(p,s):
    p.locator('.savedShows label').filter(has_text=s['title']).click()
    p.locator('#startShow').click()
    visible(p,s)
def queue(p,s):
    return p.evaluate('slug=>BoothSync.queue(slug)',s['showId'])
def pending_contact(p):
    p.evaluate('''async () => {
       const ts=Date.now();
       await BoothSync.save([{id:crypto.randomUUID(),slug:key,device:device.uuid,kind:'contact',
         email:'qa@example.invalid',ts,start:ts,tracking:false,consent:true,requested:[],views:[]}]);
    }''')

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True,args=['--autoplay-policy=no-user-gesture-required'])
    errors=[]
    def page(ctx):
        p=ctx.new_page()
        p.on('pageerror',lambda exc: errors.append(str(exc)))
        p.set_default_timeout(7000)
        return p
    display=browser.new_context(has_touch=True,viewport=dict(width=1280,height=720))
    p=page(display)
    try:
        p.goto(URL+'app/')
        connect(p,a['showCode'])
        visible(p,a)
        first=p.url
        assert first==URL.rstrip('/')+api('pair',dict(code=a['showCode']))['url']
        assert p.evaluate('device.uuid') not in first
        menu(p)
        expect(p.locator('#autoLaunch')).not_to_be_checked()
        p.locator('#enterCode').click()
        p.locator('#backToShows').click()
        p.locator('#enterCode').click()
        connect(p,b['showCode'])
        visible(p,b)
        second=p.url
        assert second!=first and second==URL.rstrip('/')+api('pair',dict(code=b['showCode']))['url']
        assert p.evaluate('device.uuid') not in second
        assert len([name for name in p.evaluate('caches.keys()') if name.startswith('b2l-show-v2-')])==2
        # F5 is scoped to the selected show, even when both have pending edits.
        admin('save',dict(a,headline='Changes for the first show'))
        b=admin('save',dict(b,headline='Changes for the active show'))
        p.keyboard.press('F5')
        expect(p.locator('#notice')).to_contain_text('Show v'+str(b['version'])+' synced')
        assert p.url==second and p.evaluate('show.headline')==b['headline']
        assert p.evaluate('async slug=>(await BoothSync.catalog(slug)).version',a['showId'])==a['version']
        print('PASS F5 updates the active show only',flush=True)
        # An older build saved the original route. Its credentials and slot must survive.
        p.evaluate('''async slug=>{
            const d=await BoothSync.device(slug);
            d.url=d.url.replace('/app/','/pwa/');
            await BoothSync.mark(slug,d);
        }''',a['showId'])
        display.set_offline(True)
        menu(p)
        screenshot(p,'saved-shows')
        assert p.locator('.savedShows label').count()==2
        for w,h in [(390,844),(800,420),(1280,720)]:
            p.set_viewport_size(dict(width=w,height=h))
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert p.locator('#startShow').bounding_box()['y']+50<=h
        # An offline deep link preselects its own show even when the other one ran last.
        p.goto(first)
        expect(p.locator('.savedShows label:has(:checked)')).to_contain_text(a['title'])
        p.locator('#startShow').click()
        visible(p,a)
        assert p.url==first
        assert p.evaluate('device.url')==first[len(URL)-1:]
        pending_contact(p)
        assert queue(p,a)['leads']==1 and queue(p,b)['leads']==0
        p.keyboard.press('Control+Alt+s')
        unlock(p,a)
        p.locator('#changeShow').click()
        choose(p,b)
        assert queue(p,b)['leads']==0 and queue(p,a)['leads']==1
        menu(p)
        p.locator('#autoLaunch').check()
        p.wait_for_function('()=>BoothSync.autoStart()')
        menu(p)
        expect(p.locator('#startShow')).to_contain_text('10s')
        p.locator('.savedShows label').first.click()
        expect(p.locator('#startShow')).to_have_text('Next')
        menu(p)
        visible(p,b)
        print('PASS two shows, portrait, short window, local media, offline choice, UUID, auto-start and cancel',flush=True)
        display.set_offline(False)
        p.wait_for_function('async s=>(await BoothSync.queue(s)).leads===0',arg=a['showId'],timeout=15000)
        assert len(admin('visits&show='+a['slug']))==1 and len(admin('visits&show='+b['slug']))==0
        other=page(browser.new_context())
        other.goto(second)
        expect(other.locator('#pairCode')).to_be_visible()
        assert other.url==URL+'app/' and not other.evaluate('key')
        connect(other,b['showCode'])
        expect(other.locator('#pairProgress')).to_contain_text('No free device slots')
        editor=browser.new_context(viewport=dict(width=1366,height=850))
        assert editor.request.post(URL+'api.php?op=login',headers={'X-Studio':'1'},
            data=(Path(__file__).parent/'data'/'runner.json').read_text()).ok
        studio=page(editor)
        studio.goto(URL+'studio.php?show='+b['slug']+'&page=library')
        expect(studio.locator('[data-slots]')).to_have_text('1 / 1')
        studio.locator('.deviceCount').click()
        expect(studio.locator('[data-slots]')).to_have_text('1 / 1')
        screenshot(studio,'devices')
        studio.locator('[data-act=newCode]').click()
        studio.locator('#newCodeConfirm').click()
        expect(studio.locator('.sideCode strong')).not_to_have_text(b['showCode'])
        fresh=studio.locator('.sideCode strong').text_content()
        await_report='async()=>{await reportStatus();return !locked && online}'
        p.wait_for_function(await_report)
        studio.locator('[data-decision=disconnected]').click()
        studio.locator('#accessConfirm').click()
        expect(studio.locator('[data-slots]')).to_have_text('0 / 1')
        p.evaluate('reportStatus()')
        expect(p.locator('#showMenu')).to_be_visible()
        p.locator('#showMenu').click()
        expect(p.locator('.savedShows label')).to_have_count(1)
        choose(p,a)
        connect(other,fresh)
        visible(other,b,'2')
        assert other.url==second
        assert len(other.evaluate('BoothSync.savedShows()'))==1
        other.goto(first)
        expect(other.locator('#pairCode')).to_be_visible()
        other.locator('#backToShows').click()
        expect(other.locator('.savedShows label')).to_have_count(1)
        # A URL is not a credential. The second profile cannot open the first show.
        assert other.evaluate('key')==''
        assert not errors, errors
        print('PASS upload to original show, editor devices, capacity, new code, disconnect, other profile and number',flush=True)
    except Exception:
        print('Page errors',errors,flush=True)
        screenshot(p,'desktop-error')
        raise
    finally:
        browser.close()
