"""Two companies, real HTTP sessions, media ownership and a separate PWA."""
from client import URL, admin, api, access, uuid, secrets, time, CookieJar, u, json, HTTPError
from pathlib import Path
import subprocess
import base64

def session():
    return u.build_opener(u.ProxyHandler({}), u.HTTPCookieProcessor(CookieJar()))

def request(browser, op='', data=None, code=200, headers=None, prefix='api.php?op='):
    if headers is None:
        headers = {'X-Studio':'1', 'Content-Type':'application/json'}
    payload = json.dumps(data).encode() if isinstance(data,dict) else data
    try:
        response = browser.open(u.Request(URL+prefix+op, data=payload, headers=headers),timeout=8)
    except HTTPError as exc:
        response = exc
    body = response.read()
    assert response.code==code, (op,response.code,body[:130])
    if 'application/json' in response.headers.get('Content-Type',''):
        return json.loads(body)
    return body

a,b,guest=session(),session(),session()
request(guest,code=401)
request(guest,'account',code=403,prefix='app/api.php?op=')
def fixture_code(purpose='register-account',expired=False):
    # A fresh synthetic challenge in the local test DB. No exception or test secret in the web API.
    args=['php',str(Path(__file__).parent/'captcha-fixture.php'),purpose,'expired' if expired else 'live']
    return json.loads(subprocess.check_output(args))

def enroll(browser):
    values=dict(email='team-'+uuid.uuid4().hex+'@example.invalid',password=secrets.token_hex(18),
                name='Automated test',company='QA – čćž')
    assert request(browser,'register-account',values,422)['captchaRequired']
    sample=request(browser,'captcha',dict(purpose='register-account'))
    assert set(sample)=={'id','image'}
    assert base64.b64decode(sample['image'].split(',')[1]).startswith(b'\x89PNG')
    refreshed=request(browser,'captcha',dict(purpose='register-account',previous=sample['id']))
    assert sample['id']!=refreshed['id']
    request(browser,'register-account',dict(values,captchaId=refreshed['id'],captchaAnswer='!!!!!!'),422)
    expired=fixture_code(expired=True)
    request(browser,'register-account',dict(values,**expired),422)
    wrong=fixture_code()
    request(browser,'register-account',dict(values,**dict(wrong,captchaAnswer='!!!!!!')),422)
    request(browser,'register-account',dict(values,**wrong),422)
    previous=fixture_code()
    request(browser,'captcha',dict(purpose='register-account',previous=previous['captchaId']))
    request(browser,'register-account',dict(values,**previous),422)
    challenge=fixture_code()
    request(browser,'register-account',dict(values,**challenge))
    request(guest,'register-account',dict(values,**challenge),422)
    assert request(browser)==[]
    return values

first=enroll(a)
other=enroll(b)
# Marketing inquiries are readable only by the local site operator, never by another company.
assert request(a,'account')['account']['siteOperator'] is False
request(guest,'site-inbox',code=403)
request(a,'site-inbox',code=403)
request(a,'site-handle',dict(id=1,handled=True),403)
req=dict(name='Sample Visitor',company='Exhibitor QA',email='test@example.invalid',topic='demo',message=uuid.uuid4().hex)
request(guest,'site-contact',req,422)
request(guest,'site-contact',dict(req,**fixture_code('register-account')),422)
sample=request(guest,'site-code',{})
assert sample['image'].startswith('data:image/png;base64,')
testcode=fixture_code('contact')
request(guest,'site-contact',dict(req,**testcode))
request(guest,'site-contact',dict(req,**testcode),422)
entry=admin('site-inbox')['items'][0]
assert entry['message']==req['message'] and entry['topic']=='Request a demo'
admin('site-handle',dict(id=entry['id'],handled=True))
assert admin('site-inbox')['items'][0]['handled_at']
request(guest,'site-inbox',code=403,prefix='app/api.php?op=')
for page in ['', 'about.php', 'plans.php', 'contact.php', 'privacy.php', 'ordering.php', 'studio.php','?show=milan-2027&page=library']:
    html=request(guest,prefix=page)
    assert b'Open PWA' not in html and b'href="./app/' not in html
    assert (b'src="./app.js"' in html) == (page.startswith('?show') or page=='studio.php')
print('PASS public site, hidden kiosk, contact form and separate website inbox')
aid=request(a,'account')['account']['companyId']
bid=request(b,'account')['account']['companyId']
assert aid!=bid
seed=admin()[0]
slug='owner-'+str(uuid.uuid4())
seed.update(slug=slug,title='Private catalog',version=0,companyId=bid)
s=request(a,'save',seed)
assert request(b)==[]
for op in ['visits','devices','survey-results','display-status']:
    request(b,op+'&show='+slug,code=404)
request(b,'save',s,404)
request(b,'save',dict(s,version=0),404)
request(a,'save',dict(s,version=0),409)
for op in ['delivery','access','new-code','badge-save','badge-retry']:
    request(b,op,dict(slug=slug),404)
request(a,'save',s,403,{'X-Studio':'1','Origin':'https://invalid.example'})
# The file must also be inaccessible via URL or by embedding it in a different show.
f=(Path(__file__).resolve().parent.parent/'code/assets/16.jpg').read_bytes()
boundary=secrets.token_hex(16)
raw=('--'+boundary+'\r\nContent-Disposition: form-data; name="media"; filename="test.jpg"\r\nContent-Type: image/jpeg\r\n\r\n').encode()+f+('\r\n--'+boundary+'--\r\n').encode()
m=request(a,'upload',raw,headers={'X-Studio':'1','Content-Type':'multipart/form-data; boundary='+boundary})
assert request(a,prefix=m['src'])==f
request(b,prefix=m['src'],code=404)
request(guest,prefix=m['src'],code=401)
seed['media'][0]['src']=m['src']
request(b,'save',dict(seed,slug='private-'+uuid.uuid4().hex),404)
s=request(a,'save',dict(seed,version=s['version']))
storage = Path(__file__).parent/'data'
media = storage/'shows'/s['showId']/'media'
filename = m['src'].split('=')[1]
assert (media/filename).read_bytes()==f and not (storage/'pending'/filename).exists()
assert request(a,prefix=m['src'])==f
uploadHeaders={'X-Studio':'1','Content-Type':'multipart/form-data; boundary='+boundary}
request(b,'upload&show='+slug,raw,404,uploadHeaders)
direct=request(a,'upload&show='+slug,raw,headers=uploadHeaders)
assert (media/direct['src'].split('=')[1]).read_bytes()==f
hint={'Referer':URL+'studio.php?show='+slug+'&page=library'}
assert request(a,prefix=direct['src'],headers=hint)==f
request(b,prefix=direct['src'],headers=hint,code=404)
font=(storage.parent.parent/'code/assets/inter.woff2').read_bytes()
rawFont=('--'+boundary+'\r\nContent-Disposition: form-data; name="font"; filename="test.woff2"\r\nContent-Type: font/woff2\r\n\r\n').encode()+font+('\r\n--'+boundary+'--\r\n').encode()
uploaded=request(a,'font&show='+slug,rawFont,headers=uploadHeaders)
assert (media/uploaded['src'].split('=')[1]).read_bytes()==font
assert request(a,prefix=uploaded['src'],headers=hint)==font
copy=request(a,'save',dict(seed,slug='copy-'+uuid.uuid4().hex,version=0))
assert (storage/'shows'/copy['showId']/'media'/filename).read_bytes()==f
print('PASS direct uploads, staged files, same-workspace copies and cross-company isolation')
d=dict(uuid=str(uuid.uuid4()),slug=slug,secret=secrets.token_hex(32))
n=api('register',dict(uuid=d['uuid'],slug=slug,code=s['showCode']),d)['number']
device=request(a,'display-status&show='+slug)['devices'][0]
assert device['state']=='approved'
route=api('pair',dict(code=s['showCode']))['url'].lstrip('/')
headers={'X-Display-Key':d['secret'],'X-Show':slug}
request(guest,prefix=route+m['src'],code=403)
assert request(guest,prefix=route+m['src'],headers=headers)==f
request(guest,prefix=route+direct['src'],headers=headers,code=404)
# An editor session, even with both headers, never widens the display controller.
assert request(guest,prefix=route+'api.php?op=kiosk&show='+slug,headers=headers)['slug']==slug
both={**headers,'X-Studio':'1','X-Booth':'1','Content-Type':'application/json'}
directory=Path(__file__).parent/'data'/'shows'/s['showId']
assert route=='app/'+s['showId']+'/'
def snapshot(folder):
    return {p.relative_to(folder):(p.stat().st_mtime_ns,p.read_bytes()) for p in folder.rglob('*') if p.is_file()}
published=snapshot(directory/'content')
status=dict(slug=slug,device=d['uuid'],version=s['version'],content='ready',analytics=0,leads=0)
for entry in ('app/ajax.php','app/api.php','pwa/api.php',route+'api.php',route+'ajax.php'):
    for action in ('save','upload','font','access','new-code','badge-save'):
        request(a,action,s,403,both,entry+'?op=')
    request(a,'visits&show='+slug,code=403,headers=both,prefix=entry+'?op=')
    assert request(guest,'status',status,headers=both,prefix=entry+'?op=')['version']==s['version']
request(a,'status',status,403,both)
request(a,'visit',status,403)
request(a,'save',s,403,both)
assert snapshot(directory/'content')==published
print('PASS separated app and editor controllers, legacy sync, authenticated SQL fallback and unchanged content')
api('register',dict(uuid=str(uuid.uuid4()),slug=slug,code=s['showCode']),d,expected=409)
assert api('kiosk&show='+slug,d=d)['title']==s['title']
assert len(request(a,'devices&show='+slug))==1
stamp=int(time()*1000)
contact=dict(slug=slug,device=d['uuid'],id=str(uuid.uuid4()),ts=stamp,start=stamp,kind='contact',
             requested=[dict(id='demo-0')],views=[],email=first['email'],tracking=False,consent=True)
for ts in [stamp,stamp,stamp-5]:
    assert api('visit',dict(contact,ts=ts),d)['ok']
assert request(a,'dashboard')[slug]['leads']==1
assert slug not in request(b,'dashboard')
saved=request(a,'visits&show='+slug)
assert len(saved)==1
link=saved[0]['delivery']['link']
assert link.startswith('./share/?id=')
assert request(guest,prefix=link[2:],data=b'item=0',headers={'Content-Type':'application/x-www-form-urlencoded'})==f
request(guest,prefix='shows/'+s['showId']+'/media/'+filename,code=404)
request(guest,prefix='shows/'+s['showId']+'/content/app.json',code=404)
# Create a new event from an active show. Only the four event fields can be overridden.
event=dict(slug=slug,version=s['version'],title='Next event',company=s['company'],booth='B1',headline='Explore',
           showCode=s['showCode'],showId=s['showId'],modules={},delivery={'staffEmail':first['email']},media=[])
request(b,'clone',event,404)
request(a,'clone',dict(event,version=0),409)
clone=request(a,'clone',event)
new=clone['slug']
assert new!=slug and clone['version']==1 and clone['title']==event['title']
assert clone['showId']!=s['showId'] and clone['showCode']!=s['showCode']
assert clone['media']==s['media'] and clone['modules']['badge'] is False and not clone['savedBadges']
assert clone['delivery']['mode']=='staff' and not clone['delivery']['staffEmail']
assert not request(a,'visits&show='+new) and not request(a,'devices&show='+new)
assert request(a,'dashboard')[new]['leads']==0
newdir=storage/'shows'/clone['showId']
assert not (newdir/'live/analytics.log').exists()
assert not (newdir/'live/leaderboard.json').exists()
assert (newdir/'media'/filename).read_bytes()==f and not (newdir/'media'/filename).samefile(media/filename)
assert not (newdir/'media'/direct['src'].split('=')[1]).exists()
request(a,'save',dict(clone,title='Renamed copy'))
assert request(a,'visits&show='+slug)==saved and snapshot(directory/'content')==published
print('PASS fresh event, independent files, isolated visits, devices, codes and analytics')
print('PASS private show storage and token-authorized download of an uploaded image')
request(a,'logout',{})
request(a,code=401)
for attempt in range(3):
    failure=request(a,'login',dict(first,password='wrong-password'),401)
    assert failure['captchaRequired']==(attempt==2)
request(a,'login',first,422)
request(a,'login',dict(first,**fixture_code('register-account')),422)
request(a,'login',dict(first,**fixture_code('login')))
assert {row['slug'] for row in request(a)}=={slug,copy['slug'],new}
request(a,'logout',{})
request(a,'login',first)
request(a,'logout',{})
request(b,'logout',{})
print('PASS server-side CAPTCHA for registration, expiry, invalidation, refresh, replay, scoped login and reset')
print('PASS accounts, sign out, wrong password, company isolation, assets, duplicate delivery, PWA and dashboard')
