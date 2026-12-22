"""Upgrade an isolated v64 installation with an offline visit, staff access and cached media."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import admin, api, URL, uuid, secrets
from time import time

original=next(s for s in admin() if s['slug']=='milan-2027')
slug='old-'+uuid.uuid4().hex
s=admin('save',dict(original,slug=slug,title='UUID migration',version=0))
id=s['showId']
assert str(uuid.UUID(id))==id and uuid.UUID(id).version==4 and id!=original['showId']
assert len(s['showCode'])==6
resolved=api('pair',dict(code=s['showCode'],byUuid=True))
assert resolved==dict(showId=id,url='/app/'+id+'/')
owner=dict(uuid=str(uuid.uuid4()),slug=slug,secret=secrets.token_hex(32),approved=True)
owner.update(api('register',dict(slug=slug,uuid=owner['uuid'],code=s['showCode']),owner))
public=api('kiosk&show='+slug,d=owner)
assert public['slug']==slug
check=api('staff-code',dict(slug=slug,device=owner['uuid']),owner)
visit=dict(kind='analytics',finished=True,id=str(uuid.uuid4()),ts=int(time()*1000),slug=slug,device=owner['uuid'],views=[])
root=Path(__file__).parent/'data'/'shows'
assert not (root/('show-'+slug)).exists()
log=root/id/'live'/'analytics.log'
with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    context=browser.new_context()
    page=context.new_page()
    page.set_default_timeout(18000)
    page.goto(URL+'app/')
    page.wait_for_selector('#pairCode')
    assert page.evaluate('worker') is True
    page.reload()
    page.wait_for_selector('#pairCode')
    assert page.evaluate('!!navigator.serviceWorker.controller')
    page.evaluate("""async ([catalog, owner, check])=>{
      const name=catalog.slug;
      await BoothSync.mark(name,owner);
      const snapshot=await saveOffline(catalog,owner);
      snapshot.shellRevision='display-64';
      await BoothSync.storeCatalog(snapshot);
      await BoothSync.activate(name);
      await BoothSync.setUpdateOnStart(false);
      await BoothSync.saveStaff(name,check);
      await BoothSync.saveSync(name,123);
    }""",[public,owner,check])
    context.set_offline(True)
    page.evaluate('row=>BoothSync.save([row])',visit)
    page.reload()
    expect(page.locator('#startShow')).to_be_enabled()
    assert page.evaluate('BoothSync.active()')==id
    assert page.evaluate('id=>BoothSync.lastSync(id)',id)==123
    assert page.evaluate('id=>BoothSync.catalog(id)',slug) is None
    assert page.evaluate('async id=>(await BoothSync.device(id)).uuid',id)==owner['uuid']
    assert page.evaluate('async id=>(await BoothSync.queue(id)).analytics',id)==1
    assert page.evaluate('([id,code])=>checkStaffCode(id,code)',[id,s['showCode']])==''
    assert page.evaluate('async id=>cachedFilesPresent(await BoothSync.catalog(id))',id)
    assert page.evaluate('async ()=>(await BoothSync.upgradeShowIds()).size')==0
    print('PASS offline UUID upgrade, device identity, staff PIN, saved media and unsent record')
    context.set_offline(False)
    page.evaluate('BoothSync.flush()')
    assert page.evaluate('async id=>(await BoothSync.queue(id)).analytics===0',id)
    assert len(log.read_text().splitlines())==1 and visit['id'] in log.read_text()
    assert page.evaluate("""async id=>{
      const owner=await BoothSync.device(id);
      const catalog=await getCatalog(id,'',8000,owner);
      const saved=await saveOffline(catalog,owner);
      return saved.slug===id && await cachedFilesPresent(saved) &&
        saved.cachedFiles.some(entry=>new URL(entry).searchParams.get('b2lShow')===id);
    }""",id)
    assert not page.evaluate('old=>caches.has(BoothSync.cacheName(old))',slug)
    rotated=admin('new-code',dict(slug=slug,previous=s['showCode']))
    assert api('pair',dict(code=rotated['showCode'],byUuid=True))==resolved
    assert page.evaluate('([id,code])=>checkStaffCode(id,code)',[id,rotated['showCode']])==''
    assert admin('display-status&show='+slug)['slots']['used']==1
    print('PASS single upload into UUID folder, new cache, PIN rotation with same URL, grant and slot')
    browser.close()
