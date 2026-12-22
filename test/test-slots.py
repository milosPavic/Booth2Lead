from client import api, admin, access, uuid, secrets

slug='slots-'+str(uuid.uuid4())
seed=next(s for s in admin() if s['slug']=='milan-2027')
s=admin('save',dict(seed,slug=slug,version=0,title='Device limits'))
code=s['showCode']
def status():
    return admin('display-status&show='+slug)
def device():
    return dict(uuid=str(uuid.uuid4()),slug=slug,secret=secrets.token_hex(32))
def register(d, c, expected=200):
    return api('register',dict(slug=slug,uuid=d['uuid'],code=c),d,expected=expected)

a,b=device(),device()
assert status()['slots']==dict(used=0,limit=1)
route=api('pair',dict(code=code))['url']
assert len(code)==6 and route=='/app/'+s['showId']+'/'
assert api('pair',dict(code=code,byUuid=True))==dict(showId=s['showId'],url=route)
assert route.startswith('/app/') and uuid.UUID(route.split('/')[2]).version==4
assert register(a,code)==dict(number=1,state='approved',url=route)
a['number']=1
assert register(a,code)['number']==1
assert api('register',dict(slug=slug,uuid=a['uuid']),a)['url']==route
assert status()['slots']==dict(used=1,limit=1)
assert 'slots' in register(b,code,409)['error']
assert len(status()['devices'])==1
staff=dict(slug=slug,device=a['uuid'])
api('staff-code',staff,expected=403)
api('staff-code',staff,b,expected=403)
api('staff-code',dict(staff,device=b['uuid']),a,expected=403)
check=api('staff-code',staff,a)
assert set(check)=={'revision','proof'} and len(check['proof'])==64
assert api('staff-code',dict(staff,revision=check['revision']),a)==dict(revision=check['revision'])
api('new-code',dict(slug=slug,previous=code),expected=403)
fresh=admin('new-code',dict(slug=slug,previous=code))['showCode']
assert fresh!=code and len(fresh)==6
renewed=api('staff-code',dict(staff,revision=check['revision']),a)
assert renewed['proof']!=check['proof'] and renewed['revision']!=check['revision']
assert api('pair',dict(code=fresh))['url']==route
assert api('pair',dict(code=fresh,byUuid=True))==dict(showId=s['showId'],url=route)
api('new-code',dict(slug=slug,previous=code),admin=True,expected=409)
api('pair',dict(code=code),expected=404)
register(b,code,404)
assert api('kiosk&show='+slug,d=a)['version']==s['version']
assert access(a,'disconnected')['ok']
assert api('staff-code',staff,a,expected=403)['disconnected']
assert status()['slots']['used']==0
assert api('kiosk&show='+slug,d=a,expected=403)['disconnected']
assert api('register',dict(uuid=a['uuid'],slug=slug),a,expected=403)['disconnected']
assert register(b,fresh)['number']==2
b['number']=2
register(a,fresh,409)
assert access(b,'blocked')['ok']
assert api('staff-code',dict(staff,device=b['uuid']),b,expected=403)['blocked']
assert register(b,fresh,403)['blocked']
assert register(a,fresh)['number']==1
entry=status()['devices'][1]
api('access',dict(slug=slug,number=2,decision='approved',previous='blocked',challenge=entry['challenge']),admin=True,expected=409)
assert status()['slots']==dict(used=1,limit=1)
assert status()['showCode']==fresh
print('PASS one slot, reconnect, manual code rotation, stale changes, disconnect, block and capacity on unblock')

# Release only the caller's own slot. A repeated release cannot undo an editor block.
cmd=dict(slug=slug,device=a['uuid'])
api('release-display',cmd,expected=403)
api('release-display',cmd,b,expected=403)
api('release-display',dict(cmd,device=b['uuid']),a,expected=403)
assert api('release-display',dict(cmd,device=b['uuid']),b)['blocked']
assert status()['slots']==dict(used=1,limit=1)
assert api('release-display',cmd,a)['ok']
assert api('release-display',cmd,a)['ok']
assert status()['slots']==dict(used=0,limit=1)
assert api('kiosk&show='+slug,d=a,expected=403)['disconnected']
assert register(device(),fresh)['number']==3
assert status()['slots']==dict(used=1,limit=1)
print('PASS authenticated display release, retry, blocked state and slot reuse')
