"""Test the actual QR flow in isolated Chrome contexts against two PHP workers."""
import csv, io, json, os, socket, subprocess, time
from contextlib import ExitStack
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
from client import admin, access, URL, uuid

root = Path(__file__).resolve().parents[1]
slug = 'qa-'+uuid.uuid4().hex
seed = next(x for x in admin() if x['slug']=='milan-2027')
survey = dict(title='Design Week feedback', placement='only', enabled=True, channel='both', questions=[
    dict(type='rating',prompt='How would you rate the collection?',options=[],required=True),
    dict(type='single',prompt='Where would you use it?',options=['Home','Office'],required=True),
    dict(type='multi',prompt='What caught your eye?',options=['Fabric','Shape','Color'],required=False),
    dict(type='text',prompt='Anything else?',options=[],required=False)])
show = admin('save',dict(seed,title='Survey phone test',slug=slug,version=0,survey=survey))
directory = root/'test/data/shows'/show['showId']
live=directory/'live'
errors=[]
def shot(p, name):
    if os.getenv('B2L_TEST_SHOTS'):
        p.screenshot(path=str(Path(os.environ['B2L_TEST_SHOTS'])/('survey-'+name+'.png')))

def worker(stack):
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    server=subprocess.Popen(['php','-S',f'127.0.0.1:{port}','-t','code','code/devp/router.php'],
        cwd=root,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,env=dict(os.environ,B2L_TEST='1',B2L_PUBLIC_URL='https://example.invalid'))
    stack.callback(server.wait)
    stack.callback(server.terminate)
    time.sleep(.45)
    assert server.poll() is None
    return f'http://127.0.0.1:{port}/'

def page(w=1280,h=760):
    p=browser.new_context(has_touch=True,viewport=dict(width=w,height=h)).new_page()
    p.set_default_timeout(8000)
    p.on('pageerror',lambda e: errors.append(str(e)))
    return p

def scan():
    with kiosk.expect_response('**/ajax.php?op=survey-open') as r:
        kiosk.locator('[data-survey-scan]').tap()
    assert r.value.ok,r.value.status
    link=urlsplit(r.value.json()['url'])
    assert link.netloc=='example.invalid' and not link.query and link.path=='/phone/survey.php'
    assert show['showCode'] not in link.fragment
    expect(kiosk.locator('.phoneCode svg')).to_be_visible()
    return host+'phone/survey.php#'+link.fragment

def request(origin,op,data):
    import urllib.request, urllib.error
    req=urllib.request.Request(origin+'app/ajax.php?op=survey-'+op,data=json.dumps(data).encode(),
        headers={'Content-Type':'application/json','X-Booth':'1'})
    try:
        with urllib.request.urlopen(req,timeout=12) as response:
            return response.status,json.load(response)
    except urllib.error.HTTPError as exc:
        return exc.code,json.loads(exc.read())

def pair():
    p=page()
    p.goto(host+'app/#desktop')
    p.locator('#pairCode').fill(show['showCode'])
    p.locator('#pairGo').click()
    p.locator('#openReadyShow').click(timeout=35000)
    expect(p.locator('#visitorSurvey')).to_be_visible()
    return p

def responses():
    return admin('survey-results&show='+slug)[0]['responses']

with ExitStack() as stack, sync_playwright() as engine:
    host,other=worker(stack),worker(stack)
    browser=engine.chromium.launch(channel='chrome',headless=True)
    editor=page(1340,860)
    assert editor.request.post(URL+'api.php?op=login',headers={'X-Studio':'1'},
        data=(root/'test/data/runner.json').read_text()).ok
    editor.goto(URL+'studio.php?show='+slug+'&page=survey')
    expect(editor.locator('[data-act="channel:both"]')).to_have_attribute('aria-pressed','true')
    shot(editor,'editor')
    kiosk=pair()
    phone=page(375,720)
    old=scan()
    run=kiosk.evaluate('({id:surveyRun.id,revision:show.survey.revision})')
    link=scan()
    assert request(host,'claim',dict(token=urlsplit(old).fragment))[0]==410
    shot(kiosk,'scan')
    assert phone.request.get(link).ok
    phone.goto(link)
    assert '#' not in phone.url
    assert not responses()
    with phone.expect_response('**/ajax.php?op=survey-claim') as claim:
        phone.locator('button').click()
    assert claim.value.ok,claim.value.status
    assert not set(claim.value.json()).intersection({'slug','device','showCode','email','answers'})
    credential=claim.value.json()['token']
    assert request(other,'claim',dict(token=urlsplit(link).fragment))[0]==410
    phone.reload()
    expect(phone.locator('form')).to_be_visible()
    expect(kiosk.locator('.phoneState')).to_contain_text('Continue on your phone')
    assert not kiosk.locator('.phoneCode').count()
    print('PASS issuance, replacement, passive GET, single claim and phone reload')
    nextButton=phone.locator('[type=submit]')
    nextButton.tap()
    expect(phone.locator('#error')).to_contain_text('Please answer')
    phone.locator('label').nth(4).tap()
    shot(phone,'rating')
    nextButton.tap()
    phone.locator('label').first.tap()
    nextButton.tap()
    phone.locator('label').first.tap()
    phone.locator('label').last.tap()
    nextButton.tap()
    phone.locator('textarea').fill('Great fabric!')
    phone.context.set_offline(True)
    nextButton.tap()
    expect(phone.locator('#error')).to_contain_text('Could not confirm')
    assert not responses()
    phone.context.set_offline(False)
    nextButton.tap()
    expect(phone.locator('h1')).to_have_text('Thank you!')
    expect(kiosk.locator('#visitorSurvey')).to_be_visible()
    answers=[5,0,[0,2],'Great fabric!']
    assert request(host,'submit',dict(token=credential,answers=answers))[0]==200
    assert request(host,'submit',dict(token=credential,answers=[4,0,[],None]))[0]==409
    assert len(responses())==1 and responses()[0]['channel']=='phone' and responses()[0]['answers']==answers
    print('PASS all field types, network retry, same response receipt and conflicting replay')
    # The kiosk was offline before it heard the phone claimed this survey.
    kiosk.context.set_offline(True)
    kiosk.evaluate('run=>queueSurvey(run.id,run.revision,[2,1,null,null])',run)
    assert kiosk.evaluate('async()=> (await BoothSync.queue(key)).surveys===1')
    with kiosk.expect_response(lambda r: 'op=visit' in r.url and r.status==409) as duplicate:
        kiosk.context.set_offline(False)
    assert duplicate.value.json()['phoneReceipt']==run['id']
    until=time.monotonic()+8
    while kiosk.evaluate('async()=> (await BoothSync.queue(key)).surveys'):
        assert time.monotonic()<until, 'Duplicate was not cleared'
        kiosk.wait_for_timeout(80)
    assert len(responses())==1 and responses()[0]['answers']==answers
    print('PASS phone and offline kiosk race, final answer unchanged and local queue cleared')
    # Two separate PHP processes use the same private files.
    token=urlsplit(scan()).fragment
    with ThreadPoolExecutor(max_workers=2) as pool:
        results=list(pool.map(lambda origin:request(origin,'claim',dict(token=token)),[host,other]))
        assert sorted(code for code,_ in results)==[200,410]
        credential=next(row['token'] for code,row in results if code==200)
        assert request(host,'submit',dict(token=credential,answers=[6,0,[],None]))[0]==400
        attempts=[pool.submit(request,origin,'submit',dict(token=credential,answers=[i,1,[],None]))
            for i,origin in enumerate([host,other],1)]
        assert sorted(task.result()[0] for task in attempts)==[200,409]
    assert len(responses())==2
    expect(kiosk.locator('#visitorSurvey')).to_be_visible()
    print('PASS concurrent claims and conflicting submissions under lock')
    # Check the same questions without any network.
    kiosk.context.set_offline(True)
    kiosk.locator('label:has([value="4"])').first.tap()
    submit=kiosk.locator('#visitorSurvey [type=submit]')
    submit.tap()
    kiosk.locator('#visitorSurvey label').first.tap()
    for _ in range(3): submit.tap()
    expect(kiosk.locator('#surveyPrompt')).to_have_text(survey['questions'][0]['prompt'])
    assert kiosk.evaluate('async()=> (await BoothSync.queue(key)).surveys===1')
    kiosk.context.set_offline(False)
    expect(kiosk.locator('[data-survey-scan]')).to_be_visible()
    until=time.monotonic()+18
    while len(responses())<3 and time.monotonic()<until: kiosk.wait_for_timeout(200)
    assert sorted(r['channel'] for r in responses())==['kiosk','phone','phone']
    editor.locator('[data-act="reviewSurvey"]').click()
    expect(editor.locator('#surveySummary')).to_contain_text('Display 01 · 1 on kiosk · 2 on phone')
    with editor.expect_download() as download:
        editor.locator('[data-act="surveyCSV"]').click()
    rows=list(csv.reader(io.StringIO(download.value.path().read_text(encoding='utf-8-sig'))))
    assert rows[0][2]=='Channel' and sorted(r[2] for r in rows[1:])==['Kiosk','Phone','Phone']
    print('PASS offline fallback and combined report and CSV')
    clone=admin('clone',dict(slug=slug,version=show['version'],title='Next survey event',
        company='New show',booth='A1',headline='Welcome'))
    assert clone['survey']==show['survey'] and clone['showId']!=show['showId']
    copied=root/'test/data/shows'/clone['showId']/'live'
    assert not (copied/'survey-links').exists() and not list((copied/'responses').glob('*/*.json'))
    assert not admin('survey-results&show='+clone['slug'])[0]['responses']
    print('PASS cloned survey starts without responses or QR sessions')
    kiosk.reload()
    kiosk.locator('#startShow').click(timeout=18000)
    ticket=urlsplit(scan()).fragment
    kiosk.evaluate('finish(false)')
    kiosk.wait_for_timeout(500)
    assert request(host,'claim',dict(token=ticket))[0]==410
    ticket=urlsplit(scan()).fragment
    path=next((live/'survey-links').glob('*.json'))
    state=json.loads(path.read_text('utf8'))
    assert ticket.split('.')[-1] not in str(state) and credential.split('.')[-1] not in str(state)
    state['open']['expires']=1
    path.write_text(json.dumps(state),encoding='utf8')
    assert request(host,'claim',dict(token=ticket))[0]==410
    ticket=urlsplit(scan()).fragment
    code,active=request(host,'claim',dict(token=ticket))
    assert code==200
    state=json.loads(path.read_text('utf8'))
    for item in state['sessions'].values(): item['expires']=1
    path.write_text(json.dumps(state),encoding='utf8')
    assert request(host,'submit',dict(token=active['token'],answers=answers))[0]==410
    kiosk.evaluate('finish(false)')
    ticket=urlsplit(scan()).fragment
    code,active=request(host,'claim',dict(token=ticket))
    assert code==200
    show['survey']['questions'][0]['prompt']='Changed question'
    show=admin('save',show)
    assert request(host,'submit',dict(token=active['token'],answers=answers))[0]==410
    print('PASS reset, scan expiry, session expiry and revision changes')
    show['survey']['channel']='phone'
    show['survey']['questions'] += [dict(type='rating',prompt='Question '+str(i)+' '+('Survey '*31).strip(),
        options=[],required=True) for i in range(5,21)]
    show=admin('save',show)
    kiosk.reload()
    kiosk.locator('#startShow').click(timeout=18000)
    expect(kiosk.locator('.surveyPhone [data-survey-scan]')).to_be_visible()
    expect(kiosk.locator('#visitorSurvey')).to_have_count(0)
    kiosk.context.set_offline(True)
    expect(kiosk.locator('#visitorSurvey')).to_be_visible()
    kiosk.context.set_offline(False)
    expect(kiosk.locator('.surveyPhone [data-survey-scan]')).to_be_visible()
    kiosk.context.set_offline(True)
    kiosk.locator('label:has([value="3"])').first.tap()
    kiosk.context.set_offline(False)
    expect(kiosk.locator('#visitorSurvey input:checked')).to_have_value('3')
    kiosk.evaluate('finish(false)')
    print('PASS phone setting, offline kiosk and reconnect before and during a response')
    small=page(320,568)
    small.goto(scan())
    small.locator('button').tap()
    for i in range(20):
        expect(small.locator('.progress span')).to_have_text(f'{i+1} / 20')
        assert small.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if i!=3: small.locator('label').first.tap()
        small.locator('button[type=submit]').tap()
    expect(small.locator('h1')).to_have_text('Thank you!')
    expect(kiosk.locator('.surveyPhone [data-survey-scan]')).to_be_visible()
    print('PASS 20 questions on a small phone')
    ticket=urlsplit(scan()).fragment
    code,active=request(host,'claim',dict(token=ticket))
    assert code==200
    access(dict(slug=slug,number=1),'blocked')
    assert request(host,'submit',dict(token=active['token'],answers=answers))[0]==410
    assert not errors, errors
    print('PASS revoked device and no browser errors')
    browser.close()
