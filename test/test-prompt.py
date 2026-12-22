from client import api, admin, allow_displays, URL, uuid, secrets, time
s=next(x for x in admin() if x['slug']=='milan-2027')
slug='prompt-'+str(uuid.uuid4())
s.update(slug=slug,title='Touch preview',version=0,modules=dict(checkin=False,badge=False,basket=True,analytics=True),
         attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint=''))
s.pop('survey',None)
s=admin('save',s)
allow_displays(slug,2)
screens=[]
for i in range(2):
 d=dict(uuid=str(uuid.uuid4()),slug=slug,secret=secrets.token_hex(32))
 d['number']=api('register',dict(uuid=d['uuid'],slug=slug,code=s['showCode']),d)['number']
 screens.append(d)
for value in [-5,120,121,1.5,'60',True,None]:
 s['attract']['promptAfter']=value
 api('save',s,admin=True,expected=400)
for value in [0,1,119,60]:
 s['attract']['promptAfter']=value
 s=admin('save',s)
 data=[api('kiosk&show='+slug,d=d) for d in screens]
 assert data[0]==data[1] and data[0]['attract']['promptAfter']==value
s['attract'].update(mode='video',mediaId=next(m['id'] for m in s['media'] if m['type']=='video'),sound='yes')
api('save',s,admin=True,expected=400)
for sound in [True,False]:
 s['attract']['sound']=sound
 s=admin('save',s)
 assert all(api('kiosk&show='+slug,d=d)['attract']['sound']==sound for d in screens)
print('PASS attract audio enabled and disabled on both displays')
print('PASS optional and invalid settings, saved prompt and identical catalogs on two displays')
print(URL+'?show='+slug+'&page=attract')
