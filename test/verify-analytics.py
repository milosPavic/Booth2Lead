'''Compare kiosk actions with the offline queue, server rows, Analytics and Leads.'''
import json
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import admin, allow_displays, uuid, URL

seed = next(x for x in admin() if x['slug']=='milan-2027')
seed.pop('survey',None)
slug = 'qa-'+uuid.uuid4().hex
email = 'repeat@example.invalid'

def group(key, parent='', items=(), products=()):
    return dict(id=key, title=key.title(), parentId=parent, items=list(items), products=list(products),
                visible=True, icon='', cover='', description='')

s = admin('save',dict(seed,slug=slug,version=0,title='Analytics test',
    delivery=dict(mode='staff', days=7),home='collections',
    modules=dict(checkin=True,badge=False,analytics=True,basket=True),
    collections=[group('furniture'),group('seating','furniture'),
                 group('armchairs','seating',['demo-0','demo-1','demo-3'],['linea']),
                 group('lighting',items=['demo-2'],products=['halo']),
                 group('interiors',items=['demo-4','demo-5'],products=['shell'])],
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))
log = Path(__file__).parent/'data'/'shows'/s['showId']/'live'/'analytics.log'
allow_displays(slug,2)

def act(page, action):
    page.locator('[data-act="'+action+'"]').first.tap()

def rows():
    return admin('visits&show='+slug)

def connect(number):
    ctx=browser.new_context(has_touch=True,viewport=dict(width=1366,height=768))
    page=ctx.new_page()
    page.set_default_timeout(8500)
    page.on('pageerror',lambda exc:errors.append(str(exc)))
    page.goto(URL+'app/')
    page.locator('#pairCode').fill(s['showCode'])
    page.locator('#pairGo').tap()
    expect(page.locator('#deviceNumber')).to_have_text(str(number),timeout=35000)
    page.wait_for_function('!checking && !syncing')
    return page

def wait_upload(page, count):
    start=time.monotonic()
    while True:
        pending=page.evaluate('''async()=>[syncing,await BoothSync.queue(key)]''')
        data=rows()
        if not pending[0] and not any(pending[1].values()) and len(data)==count:
            print('Server and local queue agree after %.2fs, %d rows'%(time.monotonic()-start,len(data)))
            return data
        assert time.monotonic()-start < 28,(pending,len(data),count)
        time.sleep(.12)

def submit(form, linked):
    field=form.locator('[name=email]')
    field.fill(email)
    field.blur()
    form.locator('[name=consent]').check()
    form.locator('[name=tracking]').set_checked(linked)
    form.locator('button.primary').tap()

def report(page):
    editor.goto(URL+'studio.php?show='+slug+'&page='+page)
    expect(editor.locator('#panel .stats b')).to_have_count(3)
    return editor.locator('#panel .stats b').all_inner_texts()

def table(title):
    return editor.get_by_role('heading',name=title,exact=True).locator(
        'xpath=following-sibling::div[1]//tbody/tr').evaluate_all(
        'rows=>rows.map(r=>Array.from(r.cells,c=>c.innerText))')

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    errors=[]
    a,b=connect(1),connect(2)
    assert a.evaluate('device.uuid')!=b.evaluate('device.uuid')
    assert a.evaluate('show.slug')==b.evaluate('show.slug')==s['showId']
    catalog = '() => { const {products, items, groups} = showCatalog(show); return {products, items, groups} }'
    assert a.evaluate(catalog)==b.evaluate(catalog)
    print('PASS identical products, media and collections on both devices')
    assert not rows()
    act(a,'begin:products')
    act(a,'guest')
    stat=a.evaluate('statsID')
    for key in ['furniture','seating','armchairs']:
        act(a,'category:'+key)
    assert a.evaluate('session.views.length+session.productViews.length')==0
    act(a,'openProduct:linea')
    act(a,'pick:@linea')
    before=a.url
    s=admin('save',dict(s,headline='Changed during test'))
    a.keyboard.press('F5')
    expect(a.locator('#notice')).to_contain_text('synced',timeout=16000)
    assert a.url==before and a.evaluate('statsID')==stat
    assert a.evaluate('session.productViews.length')==1
    assert a.evaluate('show.version')==s['version']
    print('PASS idle and filters generate no views, F5 keeps the visit and product view')
    a.evaluate('BoothSync.flush(key)')
    wait_upload(a,0)
    other=a.context.new_page()
    other.goto(URL+'app/')
    expect(other.locator('#startShow')).to_be_enabled(timeout=16000)
    other.evaluate('BoothSync.flush()')
    other.close()
    assert not rows() and not log.exists()
    print('PASS no upload during a visit, including manual flush')
    a.context.set_offline(True)
    act(a,'view:demo-0')
    a.wait_for_timeout(1100)
    a.locator('#modal [data-act=close]').tap()
    act(a,'browse:gallery')
    act(a,'category:')
    act(a,'category:lighting')
    act(a,'mediaType:image')
    act(a,'view:demo-2')
    a.locator('#modal [data-act="pick:demo-2"]').tap()
    a.locator('#modal [data-act=close]').tap()
    act(a,'browse:products')
    assert a.url==before
    assert a.evaluate('session.productViews.length')==2
    act(a,'basket')
    a.locator('#basketSend').tap()
    submit(a.locator('#request'),False)
    expect(a.locator('[data-act="begin:gallery"]')).to_be_visible()
    assert a.evaluate('session===null && basket.length===0 && !statsID')
    assert a.evaluate('''async()=>{const q=await BoothSync.queue(key);return q.analytics===1 && q.leads===1}''')
    assert not rows() and not log.exists()
    a.context.set_offline(False)
    data=wait_upload(a,2)
    assert len(data)==2
    first=log.read_bytes()
    assert first.endswith(b'\n') and first.count(b'\n')==1 and email.encode() not in first
    assert not (log.parent/'analytics').exists()
    anon=next(x for x in data if x['kind']=='analytics')
    contact=next(x for x in data if x['kind']=='contact')
    assert anon['id']==stat and anon['id']!=contact['id'] and anon['station']==contact['station']==1
    assert not anon['email'] and not anon['name'] and not anon['badge'] and email not in json.dumps(anon)
    assert contact['email']==email and not contact['views'] and not contact['productViews']
    assert len(contact['requested'])==2 and all('collectionId' not in x for x in contact['requested'])
    assert [x['collectionId'] for x in anon['requestSources']]==['armchairs','lighting']
    assert [x['id'] for x in anon['views']]==['demo-0','demo-2']
    assert [x['collectionId'] for x in anon['views']]==['armchairs','lighting']
    assert anon['views'][0]['productId']=='linea' and anon['views'][0]['seconds']>=1
    assert len(anon['productViews'])==2
    print('PASS offline, two selections, nested sources, viewing time, anonymous activity and unlinked lead')
    act(b,'begin:gallery')
    submit(b.locator('#check'),True)
    data=wait_upload(b,3)
    assert len([x for x in data if x['kind']=='contact'])==2
    assert log.read_bytes()==first
    act(b,'mediaType:image')
    act(b,'view:demo-2')
    b.locator('#modal [data-act=close]').tap()
    act(b,'finish')
    expect(b.locator('[data-act="begin:products"]')).to_be_visible()
    act(b,'begin:gallery')
    act(b,'guest')
    act(b,'view:demo-4')
    b.evaluate('''()=>{show.attract.seconds=1;show.attract.promptAfter=0;idle()}''')
    expect(b.locator('[data-act="begin:products"]')).to_be_visible()
    assert b.evaluate('!session && !activeView && !statsID && !modal.open')
    data=wait_upload(b,5)
    assert len(data)==5 and len(set(x['id'] for x in data))==5
    assert log.read_bytes().startswith(first) and log.read_bytes().count(b'\n')==3
    assert admin('dashboard')[slug]['visits']==3
    assert sum(x['kind']=='analytics' for x in data)==3
    optin=next(x for x in data if x['kind']=='contact' and x['station']==2)
    assert optin['email']==email and [v['id'] for v in optin['views']]==['demo-2']
    assert all(not x['email'] for x in data if x['kind']=='analytics')
    print('PASS separate device, explicit linking, repeat email, timeout with open viewer')
    studio=browser.new_context(has_touch=True)
    assert studio.request.post(URL+'api.php?op=login',headers={'X-Studio':'1'},
        data=(Path(__file__).parent/'data'/'runner.json').read_text()).ok
    editor=studio.new_page()
    editor.on('pageerror',lambda exc:errors.append(str(exc)))
    stats=report('analytics')
    assert stats[:2]==['3','4'],stats
    stations=table('Kiosk performance')
    assert [x[1:5] for x in stations]==[['1','2','1','1'],['2','2','1','0']],stations
    products=table('Product performance')
    assert ['Linea Armchair','2','1','1'] in products,products
    groups=table('Collection performance')
    assert any('Armchairs' in x[0] and x[1]=='1' and x[3]=='1' for x in groups),groups
    assert any('Lighting' in x[0] and x[1]=='1' and x[3]=='1' for x in groups),groups
    media=table('Media performance')
    assert sum(int(x[1]) for x in media)==4,media
    act(editor,'chooseStation:01')
    expect(editor.locator('#panel .stats b').first).to_have_text('1')
    act(editor,'chooseStation:02')
    expect(editor.locator('#panel .stats b').first).to_have_text('2')
    leads=report('leads')
    assert leads==['1','2','1'],leads
    # Ensure status for both devices is a completed, non-stale upload.
    for page in (a,b):
        page.evaluate('reportStatus()')
    devices=admin('display-status&show='+slug)['devices']
    assert len(devices)==2
    assert all(d['last_lead'] and d['last_analytics'] and d['drained'] and
               d['leads']==d['analytics']==d['data_error']==0 for d in devices)
    # The online editor's preview never creates a visitor.
    editor.goto(URL+'studio.php?show='+slug+'&page=games')
    act(editor,'preview')
    act(editor,'begin:gallery')
    act(editor,'guest')
    act(editor,'view:demo-0')
    editor.locator('#modal [data-act=close]').tap()
    act(editor,'exitpreview')
    assert len(rows())==5
    print('PASS device sync status, preview excluded')
    print('PASS editor reports: 3 visits, 4 media views, 2 product views, 1 unique contact, 2 visits with contact, 1 request for 2 items')
    # Full local reload intentionally ends the old visit even though it restores a public route.
    act(a,'begin:products')
    act(a,'guest')
    act(a,'openProduct:halo')
    before=a.url
    prev=a.evaluate('statsID')
    with a.expect_navigation(wait_until='load',timeout=30000):
        a.keyboard.press('Alt+F5')
    expect(a.locator('.productIntro h1')).to_have_text('Halo Pendant')
    current=a.evaluate('statsID')
    assert a.url==before and current!=prev
    act(a,'finish')
    data=wait_upload(a,7)
    extra=[v for v in data if v['id'] in (prev,current)]
    assert len(extra)==2 and all(v['kind']=='analytics' and len(v['productViews'])==1 for v in extra)
    print('PASS local Alt+F5 restores the same page as a new anonymous visit')
    s=admin('save',dict(s,modules=dict(s['modules'],analytics=False)))
    a.wait_for_function('!checking && !syncing')
    a.keyboard.press('F5')
    a.wait_for_function('()=>!show.modules.analytics && !checking')
    act(a,'begin:gallery')
    act(a,'guest')
    act(a,'view:demo-0')
    a.locator('#modal [data-act=close]').tap()
    act(a,'finish')
    wait_upload(a,7)
    assert log.read_bytes().count(b'\n')==5
    # Simulate loss of the document before its exit handler runs. The next
    # offline boot should finalize the last draft without restoring identity.
    b.context.set_offline(True)
    b.evaluate("""()=>{show.modules.analytics=true;show.modules.checkin=false;
        window.addEventListener('pagehide',e=>e.stopImmediatePropagation(),{capture:true})}""")
    act(b,'begin:gallery')
    act(b,'view:demo-2')
    interrupted=b.evaluate('statsID')
    assert b.evaluate('async()=>await record() && (await BoothSync.queue(key)).analytics===0')
    ctx=b.context
    b.close()
    restarted=ctx.new_page()
    restarted.goto(URL+'app/')
    expect(restarted.locator('#startShow')).to_be_enabled(timeout=16000)
    assert restarted.evaluate('async s=>(await BoothSync.queue(s)).analytics',s['showId'])==1
    assert log.read_bytes().count(b'\n')==5
    ctx.set_offline(False)
    restarted.wait_for_function('async s=>(await BoothSync.queue(s)).analytics===0',arg=s['showId'],timeout=25000)
    recovered=[r for r in rows() if r['id']==interrupted]
    assert len(recovered)==1 and recovered[0]['views'][0]['id']=='demo-2'
    assert log.read_bytes().count(b'\n')==6
    print('PASS live tab protected, interrupted visit recovered offline and uploaded once')
    assert not errors,errors
    browser.close()
    print('PASS no extra analytics rows when tracking disabled')
