'''Integration check with the same test DB behind separate editor and visitor origins.'''
import os
from client import admin, allow_displays, u, HTTPError, json, uuid, secrets, time
port = int(os.getenv('B2L_VISITOR_PORT','8772'))
visitor = 'http://127.0.0.1:%d/' % port
browser = u.build_opener(u.ProxyHandler({}))
def request(action, body=None, d=None, code=200, endpoint='app/ajax.php?op='):
    headers = {'Content-Type':'application/json', 'X-Booth':'1'}
    if d: headers.update({'X-Display-Key':d['secret'],'X-Show':d['slug']})
    try:
        result=browser.open(u.Request(visitor+endpoint+action,headers=headers,
            data=None if body is None else json.dumps(body).encode()),timeout=8)
    except HTTPError as e: result=e
    assert result.code==code,(action,result.code)
    if code==200: assert result.getheader('X-Booth2Lead-Test')=='1'
    if action=='ping':
        assert result.getheader('X-Booth2Lead-Visitor')=='1'
    return json.load(result)

assert request('ping')['visitorOnly']
assert browser.open(visitor+'studio.php').geturl()==visitor+'app/'
assert browser.open(visitor+'pwa/').geturl()==visitor+'app/'
assert b'/pwa/' not in browser.open(visitor+'app/').read()
for op in ('account','visits','dashboard','site-inbox'):
    request(op,code=403,endpoint='api.php?op=')
seed=next(s for s in admin() if s['slug']=='milan-2027')
routes=[]
for _ in range(2):
    slug='separate-'+uuid.uuid4().hex
    saved=admin('save',dict(seed,slug=slug,version=0,title='Host sync test'))
    code=saved['showCode']
    resolved=request('pair',{'code':code})
    assert resolved['slug']==slug
    show_id=saved['showId']
    assert request('pair',dict(code=code,byUuid=True))==dict(showId=show_id,url='/app/'+show_id+'/')
    assert resolved['url'].startswith('/app/')
    legacy=request('pair',{'code':code},endpoint='pwa/api.php?op=')
    assert legacy['url']==resolved['url'].replace('/app/','/pwa/')
    assert browser.open(visitor+legacy['url'].lstrip('/')).geturl()==visitor+resolved['url'].lstrip('/')
    endpoint=resolved['url'].lstrip('/')+'ajax.php?op='
    assert endpoint not in routes
    routes.append(endpoint)
    allow_displays(slug,2)
    screens=[]
    for n in (1,2):
        d=dict(uuid=str(uuid.uuid4()),slug=slug,secret=secrets.token_hex(32))
        grant=request('register',dict(uuid=d['uuid'],slug=slug,code=code),d)
        assert grant['number']==n and grant['state']=='approved' and grant['url']==resolved['url']
        d['number']=n
        screens.append(d)
    op='kiosk&show='+slug
    by_id=dict(screens[0],slug=show_id)
    current='kiosk&show='+show_id
    request(current,endpoint=endpoint,code=403)
    request(current,d=dict(by_id,secret=secrets.token_hex(32)),endpoint=endpoint,code=403)
    prev=request(op,d=screens[0],endpoint=endpoint)
    assert request(current,d=by_id,endpoint=endpoint)==dict(prev,slug=show_id)
    if len(routes)>1: request(current,d=by_id,endpoint=routes[0],code=403)
    request(op,endpoint=endpoint,code=403)
    if len(routes)>1:
        request(op,d=screens[0],endpoint=routes[0],code=403)
        request('visit',dict(slug=slug,device=screens[0]['uuid']),d=screens[0],endpoint=routes[0],code=403)
    request('visits&show='+slug,endpoint=endpoint,code=403)
    assert prev==request(op,d=screens[1])
    modified=admin('save',dict(saved,title='Synced '+slug))
    for d in screens:
        updated=request(op+'&version='+str(prev['version']),d=d)
        assert updated['version']==modified['version'] and updated['title']==modified['title']
        assert request(op+'&version='+str(updated['version']),d=d)['unchanged']
        now=int(time()*1000)
        visit=dict(slug=slug,device=d['uuid'],id=str(uuid.uuid4()),ts=now,start=now,kind='contact',
                   requested=[],views=[],email='qa@example.invalid',tracking=False,consent=True)
        for retry in range(2): assert request('visit',visit,d)['ok']
    assert len(admin('visits&show='+slug))==2
    request('visits&show='+slug,code=403)
print('PASS two server origins, two shows with two displays each, updates, upload retries, no editor on visitor host.')
