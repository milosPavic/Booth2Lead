'''Exercise per-show check-in and basket choices using only the isolated test database.'''
import csv, os, socket, subprocess, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import admin, allow_displays, uuid, URL

root = Path(__file__).resolve().parents[1]
seed = next(s for s in admin() if s['slug']=='milan-2027')
for field in ('survey','checkin','contactForms'):
    seed.pop(field,None)
slug = 'qa-'+uuid.uuid4().hex
show = admin('save',dict(seed,slug=slug,version=0,title='Visitor forms',home='media',phoneEntry=True,
    modules=dict(checkin=True,badge=False,analytics=True,basket=True),
    delivery=dict(mode='staff',days=7),attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))
allow_displays(slug,2)
email='visitor@example.invalid'

def shot(page,selector,name):
    if os.getenv('B2L_TEST_SHOTS'):
        page.locator(selector).screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))

def act(page,action):
    page.locator('[data-act="'+action+'"]').first.tap()

def field(page,name):
    return page.locator('[name="'+name+'"]')

def fill(form):
    field(form,'email').fill(email)
    field(form,'email').blur()

def connect(host,number):
    page=browser.new_context(has_touch=True,viewport=dict(width=1280,height=800)).new_page()
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(9000)
    page.goto(host+'app/')
    page.locator('#pairCode').fill(show['showCode'])
    page.locator('#pairGo').tap()
    expect(page.locator('#deviceNumber')).to_have_text(str(number),timeout=30000)
    page.wait_for_function('!checking && !syncing')
    return page

def configure(**choices):
    editor.goto(URL+'studio.php?show='+slug+'&page=checkin')
    form=editor.locator('#moduleForm')
    for name,on in choices.items():
        field(form,name).set_checked(on)
    version=editor.evaluate('show.version')
    form.locator('button[type=submit]').click()
    editor.wait_for_function('v=>show.version>v',arg=version)
    editor.reload()
    expect(form).to_be_visible()
    for name,on in choices.items():
        assert field(form,name).is_checked()==on,name
    return editor.evaluate('show.version')

def basket(page):
    act(page,'view:demo-0')
    page.locator('#modal [data-act="pick:demo-0"]').tap()
    if page.locator('#modal[open]').count(): page.locator('#modal [data-act=close]').tap()
    act(page,'basket')
    page.locator('#basketSend').tap()
    return page.locator('#request')

def uploaded(page,visit):
    deadline=time.monotonic()+25
    while time.monotonic()<deadline:
        waiting=page.evaluate('async()=>syncing || (await BoothSync.queue(key)).leads')
        rows=admin('visits&show='+slug)
        for row in rows:
            if row['id']==visit and not waiting:
                return row
        page.wait_for_timeout(150)
    raise AssertionError((visit,waiting,[r['id'] for r in rows]))

def refresh(page,version):
    page.keyboard.press('F5')
    page.wait_for_function('v=>show.version===v && !checking',arg=version,timeout=15000)

def phone_request(display,host,basket):
    phone=browser.new_context(viewport=dict(width=390,height=844)).new_page()
    phone.on('pageerror',lambda e:errors.append(str(e)))
    with display.expect_response(lambda r:'op=phone-open' in r.url) as opened:
        display.locator('.phoneStart button:visible').tap()
    token=opened.value.json()['url'].split('#')[1]
    phone.goto(host+'phone/#'+token)
    form=phone.locator('form')
    expect(form).to_be_visible()
    expect(field(form,'consent')).to_be_hidden()
    expect(field(form,'tracking')).to_be_hidden()
    expect(field(form,'name')).to_be_hidden()
    fill(form)
    field(form,'pin').fill(display.locator('.phonePin').inner_text())
    form.locator('button').click()
    expect(phone.locator('#company')).to_have_text('Thank you!')
    if basket:
        expect(display.locator('[data-act="begin:gallery"]')).to_be_visible()
    else:
        expect(display.locator('[data-act="basket"]')).to_be_visible()
    phone.context.close()

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    errors=[]
    studio=browser.new_context(has_touch=True,viewport=dict(width=1366,height=900))
    assert studio.request.post(URL+'api.php?op=login',headers={'X-Studio':'1'},
        data=(root/'test/data/runner.json').read_text()).ok
    editor=studio.new_page()
    editor.set_default_timeout(9000)
    editor.on('pageerror',lambda e:errors.append(str(e)))
    version=configure(checkin=False,basket=True,basketConsent=False,basketName=False,basketTracking=False)
    shot(editor,'#moduleForm','forms-send-only')
    act(editor,'page:basket')
    expect(field(editor,'basketConsent')).not_to_be_checked()
    expect(field(editor,'basketTracking')).not_to_be_checked()
    act(editor,'preview')
    act(editor,'begin:gallery')
    expect(editor.locator('#check')).to_have_count(0)
    expect(basket(editor).locator('input')).to_have_count(1)
    assert not admin('visits&show='+slug)
    page=connect(URL,1)
    assert page.evaluate('show.version')==version
    act(page,'begin:gallery')
    visit=page.evaluate('session.id')
    page.context.set_offline(True)
    checkout=basket(page)
    expect(checkout.locator('input')).to_have_count(1)
    shot(page,'#modal','forms-basket')
    fill(checkout)
    checkout.locator('button.primary').tap()
    expect(page.locator('[data-act="begin:gallery"]')).to_be_visible()
    assert page.evaluate('async()=>(await BoothSync.queue(key)).leads')==1
    v=configure(checkin=True,checkinName=False,checkinConsent=True,checkinTracking=True,basketConsent=True)
    shot(editor,'#moduleForm','forms-both')
    editor.set_viewport_size(dict(width=390,height=844))
    editor.wait_for_function("document.querySelector('aside').getBoundingClientRect().right<=0")
    assert editor.locator('#moduleForm').evaluate('f=>f.scrollWidth<=f.clientWidth')
    shot(editor,'#moduleForm','forms-portrait')
    editor.set_viewport_size(dict(width=1366,height=900))
    page.context.set_offline(False)
    contact=uploaded(page,visit)
    assert not contact['consent'] and not contact['tracking'] and not contact['views']
    assert contact['formStage']=='basket' and contact['formVersion']==version
    assert contact['delivery']['active'] and contact['requested'][0]['id']=='demo-0'
    assert 'collectionName' not in contact['requested'][0]
    editor.goto(URL+'studio.php?show='+slug+'&page=leads')
    with editor.expect_download() as downloaded:
        editor.locator('[data-act=export]').click()
    with open(downloaded.value.path(),encoding='utf-8-sig') as output:
        row=next(csv.DictReader(output))
        assert row['Contact consent']=='false' and row['Linked analytics']=='false' and row['Contact form']=='basket'
    assert row['I agree']=='No' and not row['I agree text'] and not row['I agree at (UTC)']
    columns=list(row)
    expected_keys=set('email name first last company job_title address_1 address_2 city state zipcode country phone badge_id is_user is_redeem gift date time zone unix i_agree'.split())
    assert set(contact['mmUser'])==expected_keys and contact['mmUser']['email']==email
    assert contact['mmUser']['first']==row['First name']==row['Company']==''
    print('PASS Send only, preview, offline change of rules, delivery, CSV and unlinked analytics')
    refresh(page,v)
    act(page,'begin:gallery')
    entry=page.locator('#check')
    fill(entry)
    assert not entry.evaluate('f=>f.checkValidity()')
    field(entry,'consent').check()
    field(entry,'tracking').check()
    entry.locator('button.primary').tap()
    visit=page.evaluate('session.id')
    checkout=basket(page)
    expect(checkout.locator('input')).to_have_count(0)
    assert email not in checkout.inner_text()
    checkout.locator('button.primary').tap()
    expect(page.locator('[data-act="begin:gallery"]')).to_be_visible()
    contact=uploaded(page,visit)
    assert contact['consent'] and contact['tracking'] and contact['trackingSource']=='checkin' and contact['views']
    assert contact['consentSource']=='checkin'
    assert contact['mmUser']['i_agree'] is True and 'follow-up' in contact['agreement']['text'] and contact['agreement']['at']
    print('PASS explicit consent, optional view linking, no repeated fields for the same visitor')
    v=configure(checkin=True,checkinConsent=False,checkinTracking=False,basketName=True,basketConsent=True,basketTracking=True)
    refresh(page,v)
    act(page,'begin:gallery')
    fill(entry)
    entry.locator('button.primary').tap()
    visit=page.evaluate('session.id')
    checkout=basket(page)
    expect(field(checkout,'email')).to_have_count(0)
    field(checkout,'name').fill('Sam')
    field(checkout,'name').blur()
    assert not checkout.evaluate('f=>f.checkValidity()')
    expect(field(checkout,'tracking')).not_to_be_checked()
    field(checkout,'consent').check()
    field(checkout,'tracking').check()
    checkout.locator('button.primary').tap()
    expect(page.locator('[data-act="begin:gallery"]')).to_be_visible()
    contact=uploaded(page,visit)
    assert contact['name']=='Sam'
    assert contact['consentSource']=='basket' and contact['trackingSource']=='basket' and contact['views']
    print('PASS independent consent and explicit linking only on Send')
    v=configure(checkin=True,checkinName=False,checkinConsent=False,checkinTracking=False,basket=False)
    refresh(page,v)
    act(page,'begin:gallery')
    expect(entry.locator('input')).to_have_count(1)
    expect(entry.locator('.contactNotice')).to_be_visible()
    fill(entry)
    entry.locator('button.primary').tap()
    expect(page.locator('.mediaCards')).to_be_visible()
    expect(page.locator('[data-act="basket"]')).to_have_count(0)
    visit=page.evaluate('session.id')
    act(page,'finish')
    contact=uploaded(page,visit)
    assert contact['formStage']=='checkin' and not contact['consent'] and not contact['tracking']
    print('PASS entry only with a notice')
    v=configure(checkinName=True,checkinProfile=True)
    refresh(page,v)
    act(page,'begin:gallery')
    fill(entry)
    entry.locator('summary').tap()
    for key,value in {'first':'Kai','last':'Test','company':'Sample','title':'Rep','phone':'123','postal':'02101','address2':'Unit 2'}.items():
        item=field(entry,'lead_'+key)
        item.focus()
        item.press_sequentially(value)
        expect(item).to_have_value(value)
        item.blur()
    entry.locator('button.primary').tap()
    visit=page.evaluate('session.id')
    act(page,'finish')
    contact=uploaded(page,visit)
    u=contact['mmUser']
    assert set(u)==expected_keys and u['name']=='Kai Test' and u['address_2']=='Unit 2' and u['zipcode']=='02101' and u['job_title']=='Rep',u
    editor.goto(URL+'studio.php?show='+slug+'&page=leads')
    with editor.expect_download() as downloaded:
        editor.locator('[data-act=export]').click()
    with open(downloaded.value.path(),encoding='utf-8-sig') as output:
        rows=list(csv.DictReader(output))
        row=next(r for r in rows if r['Visit ID']==visit)
        agreed=next(r for r in rows if r['I agree']=='Yes' and 'follow-up' in r['I agree text'])
        assert agreed['I agree at (UTC)'].endswith('Z') and row['I agree']=='No'
        assert list(row)==columns and row['First name']=='Kai' and row['Company']=='Sample' and row['Phone']=='123'
    expect(editor.get_by_role('columnheader',name='I agree',exact=True)).to_be_visible()
    expect(editor.get_by_role('cell',name='Mixed',exact=True)).to_be_visible()
    print('PASS identical mmUser schema, independent I agree per visit and mixed consent for repeat visitors')
    configure(checkinProfile=False,checkinName=False)
    v=configure(checkin=False,basket=False)
    refresh(page,v)
    act(page,'begin:gallery')
    expect(page.locator('.mediaCards')).to_be_visible()
    expect(page.locator('[data-act="basket"],#check')).to_have_count(0)
    act(page,'finish')
    print('PASS browsing without either form')
    v=configure(checkin=True,basket=True,basketName=False,basketConsent=False,basketTracking=False)
    # Both endpoints run on loopback. No actual phone or external SMS/email services.
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    host=f'http://127.0.0.1:{port}/'
    with subprocess.Popen(['php','-d','disable_functions=mail,curl_init','-S',f'127.0.0.1:{port}',
        '-t','code','code/devp/router.php'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
        creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),
        env=dict(os.environ,B2L_TEST='1',B2L_PUBLIC_URL='https://example.invalid')) as php:
        try:
            time.sleep(.5)
            assert php.poll() is None
            screen=connect(host,2)
            assert screen.evaluate('show.contactForms')==editor.evaluate('show.contactForms')
            act(screen,'begin:gallery')
            phone_request(screen,host,False)
            visit=screen.evaluate('session.id')
            checkout=basket(screen)
            expect(checkout.locator('input')).to_have_count(0)
            checkout.locator('button.primary').tap()
            expect(screen.locator('[data-act="begin:gallery"]')).to_be_visible()
            result=uploaded(screen,visit)
            assert not result['consent'] and result['email']==email and result['delivery']['active']
            act(screen,'begin:gallery')
            act(screen,'guest')
            visit=screen.evaluate('session.id')
            basket(screen)
            phone_request(screen,host,True)
            result=uploaded(screen,visit)
            assert not result['consent'] and not result['tracking'] and result['delivery']['active']
            assert result['contactSource']=='Phone' and set(result['mmUser'])==expected_keys
            print('PASS phone entry and basket handoff, real one-time code and delivery')
        finally:
            php.terminate()
    editor.goto(URL+'studio.php')
    act(editor,'create')
    field(editor.locator('#showForm'),'title').fill('New visitor forms')
    editor.locator('#showForm button.primary').click()
    act(editor,'page:checkin')
    expect(field(editor,'checkin')).not_to_be_checked()
    expect(field(editor,'basket')).to_be_checked()
    for name in ('basketName','basketConsent','basketTracking'):
        expect(field(editor,name)).not_to_be_checked()
    print('PASS new shows start with email only on Send')
    assert not errors,errors
    browser.close()
