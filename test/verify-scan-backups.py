"""Exercise an offline check-in and an interrupted acknowledgement in an isolated show."""
import json, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import admin, api, uuid, URL

seed=next(s for s in admin() if s['slug']=='milan-2027')
seed.pop('survey',None)
slug='badge-'+uuid.uuid4().hex
s=admin('save',dict(seed,slug=slug,title='Offline badges',version=0,prefix='QA-',
    home='collections',modules=dict(checkin=False,badge=True,basket=True,analytics=True),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))
folder=Path(__file__).parent/'data'/'shows'/s['showId']/'live'/'scans'
scan='QA-'+uuid.uuid4().hex
errors=[]
with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    context=browser.new_context(has_touch=True)
    p=context.new_page()
    p.on('pageerror',lambda exc:errors.append(str(exc)))
    p.set_default_timeout(11000)
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').tap()
    expect(p.locator('#deviceNumber')).to_have_text('1',timeout=35000)
    expect(p.locator('[data-act="begin:products"]').first).to_be_visible()
    context.set_offline(True)
    p.locator('[data-act="begin:products"]').first.tap()
    p.locator('#check input[name=badge]').fill(scan)
    p.locator('#check input[name=badge]').press('Enter')
    assert not folder.exists() and p.evaluate('(async()=> (await BoothSync.queue(key)).leads)()')==0
    p.locator('#check input[name=consent]').check()
    p.locator('#check button[type=submit],#check button:not([type])').last.click()
    expect(p.locator('#check')).not_to_be_visible()
    assert p.evaluate('!!session')
    row=p.evaluate('session')
    owner=p.evaluate('device')
    assert row['badge']==scan and p.evaluate('(async()=> (await BoothSync.queue(key)).leads)()')==1
    assert not folder.exists()
    print('PASS no capture before consent, offline scan committed before entry')
    # Simulate a lost server reply by replaying the request without acknowledging the outbox.
    row.update(kind='contact',device=owner['uuid'],slug=slug)
    owner['slug']=slug
    assert api('visit',row,owner)['scanReceipt']==row['id']
    file=folder/(row['id']+'.json')
    original=file.read_bytes()
    assert scan.encode() not in original
    api('visit',dict(row,badge='QA-changed',ts=row['ts']+1),owner,expected=409)
    p.reload()
    expect(p.locator('#deviceNumber')).to_be_visible()
    context.set_offline(False)
    p.evaluate('async () => {await BoothSync.flush()}')
    assert p.evaluate('BoothSync.scanCount(key,device.uuid)')==1
    assert file.read_bytes()==original and len(list(folder.glob('*.json')))==1
    assert p.evaluate('(async()=> (await BoothSync.queue(key)).leads)()')==0
    copies=p.evaluate('BoothSync.scanCopies(key,device.uuid)')
    assert len(copies)==1 and copies[0]['badge']==scan
    assert p.evaluate('BoothSync.scanCount("other",device.uuid)')==0
    assert admin('scan-archive',dict(slug=slug))==[[row['id'],1,row['start'],scan]]
    visits=admin('visits&show='+slug)
    assert [v['id'] for v in visits if v['kind']=='contact']==[row['id']]
    profile=next(v for v in visits if v['kind']=='contact')
    assert profile['mmUser']['i_agree'] and profile['contactSource']=='Badge'
    assert profile['agreement']['text'].startswith('I agree') and profile['agreement']['at']
    assert all(scan not in json.dumps(v) and 'mmUser' not in v and 'agreement' not in v for v in visits if v['kind']=='analytics')
    assert not errors,errors
    print('PASS offline reload, lost reply, retry, protected server archive, one local copy and one lead')
    browser.close()
