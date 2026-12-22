from client import api, admin, allow_displays, URL, uuid, secrets, time
s=next(x for x in admin() if x['slug']=='milan-2027')
slug='card-'+str(uuid.uuid4())
s.update(slug=slug,title='Card preview',version=0,modules=dict(checkin=True,badge=False,basket=True,analytics=True),
         attract=dict(mode='welcome',seconds=120,promptAfter=60,mediaId='',filename='',src='',tap='welcome',hint=''))
s.pop('survey',None)
s=admin('save',s)
allow_displays(slug,2)
screens=[]
for i in range(2):
 d=dict(uuid=str(uuid.uuid4()),slug=slug,secret=secrets.token_hex(32))
 d['number']=api('register',dict(uuid=d['uuid'],slug=slug,code=s['showCode']),d)['number']
 screens.append(d)
def catalog():
 data=[api('kiosk&show='+slug,d=d) for d in screens]
 assert data[0]==data[1]
 return data[0]
assert 'businessCard' not in catalog()
s['modules']['businesscard']=True
card=dict(email='alex@example.com',person='Alex Martin',jobTitle='Studio Director',phone='+1 212 555 0155',website='https://example.com',address='Chicago, IL',requireEmail=True)
for bad in [dict(email='not-valid'),dict(email='',phone=''),dict(website='javascript:alert(1)'),dict(website='https://user:example@site.test'),dict(requireEmail='yes'),dict(person='Alex\r\nURL:http://bad.invalid')]:
 s['businessCard']={**card,**bad}
 api('save',s,admin=True,expected=400)
s['businessCard']=card
s=admin('save',s)
assert catalog()['businessCard']==card
s['modules']['businesscard']=False
s=admin('save',s)
assert 'businessCard' not in catalog() and s['businessCard']==card
s['modules']['businesscard']=True
s=admin('save',s)
assert catalog()['businessCard']==card
print('PASS validation, off/on and both displays')
print(URL+'?show='+slug+'&page=businesscard')
