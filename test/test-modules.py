from client import api, admin, access, URL, uuid, secrets, time
s=next(x for x in admin() if x['slug']=='milan-2027')
slug="modules-"+str(uuid.uuid4())
s.update(slug=slug,title="Module Test",version=0,modules={"checkin":True,"badge":True,"basket":True,"analytics":True},
         prefix="QA-",checkin={"heading":"Hi there","askName":False},
         delivery={"mode":"staff","staffEmail":"team@example.invalid","days":11,"limit":9})
s.pop("survey",None)
s=admin('save',s)
d=dict(uuid=str(uuid.uuid4()),slug=slug,secret=secrets.token_hex(32))
d['number']=api('register',dict(uuid=d['uuid'],slug=slug,code=s['showCode']),d)['number']
def public():return api('kiosk&show='+slug,d=d)
assert public()['games']['puzzle']
original=s['games'].copy()
s['games']['enabled']=False
for k in s['modules']:s['modules'][k]=False
s=admin('save',s)
assert 'games' not in public() and 'checkin' not in public() and 'prefix' not in public()
assert not any(public()['modules'].values()) and s['prefix']=='QA-' and s['delivery']['days']==11
assert s['checkin']['heading']=='Hi there'
s['games']['enabled']=True
for k in s['modules']:s['modules'][k]=True
s=admin('save',s)
assert public()['games']['puzzle'] and all(s['games'][k]==v for k,v in original.items())
assert public()['checkin']['askName']==False and public()['prefix']=='QA-' and '@example.invalid' not in str(public())
# Require a real form submission before accepting details without a checkbox.
assert api('save',dict(s,contactForms={'basket':{'requireConsent':'no'}}),admin=True,expected=400)['error']
s=admin('save',dict(s,contactForms={'checkin':{'requireConsent':True,'offerTracking':False},
                                   'basket':{'requireConsent':False,'offerTracking':False,'askName':False}}))
assert public()['contactForms']==s['contactForms'] and 'contactFormHistory' not in public()
row=dict(kind='contact',slug=slug,id=str(uuid.uuid4()),device=d['uuid'],ts=int(time()*1000),start=int(time()*1000),
         email='forms@example.invalid',consent=False,tracking=True,views=[{'title':'Unlinked'}],requested=[],
         formStage='checkin',formVersion=s['version'])
assert api('visit',row,d,expected=400)['error']
assert api('visit',dict(row,formStage='basket'),d,expected=400)['error']
assert api('visit',dict(row,formStage='basket',requested=[dict(id='demo-0',title='Selected',collectionName='Unlinked')]),d)['ok']
stored=next(r for r in admin('visits&show='+slug) if r['id']==row['id'])
assert not stored['tracking'] and not stored['consent'] and not stored['views']
assert 'collectionName' not in stored['requested'][0] and stored['delivery']['active']
print('PASS. Test editor '+URL+'?show='+slug+'&page=modules')
