from client import api, admin, access, URL, uuid, secrets, time
def check():
 seed=next(x for x in admin() if x['slug']=='milan-2027')
 slug='qa-'+str(uuid.uuid4())
 seed.update(slug=slug,version=0,title='Access QA')
 seed['collections'][0]['products']=[seed['products'][0]['id']]
 seed['collections'][0]['icon']='fas:couch'
 s=admin('save',seed)
 assert 'fas:couch' in s['collectionArt'] and s['showCode']!=seed['showCode']
 code=s['showCode']
 assert api('pair',dict(code=code.lower()))['slug']==slug
 s['showCode']='BADBAD'
 assert admin('save',s)['showCode']==code
 op='kiosk&show='+slug
 api(op,expected=403)
 api('visits&show='+slug,expected=403)
 api('access',{},expected=403)
 ds=[];catalogs=[]
 for n in range(1,5):
  d=dict(uuid=str(uuid.uuid4()),slug=slug,secret=secrets.token_hex(32))
  reg=dict(uuid=d['uuid'],slug=slug,code=code)
  grant=api('register',reg,d)
  assert grant['state']=='pending' and grant['number']==n
  d['number']=n;ds.append(d)
  api(op,d=d,expected=403)
  assert access(d,'approved')['ok']
  assert api('register',reg,d)['state']=='approved'
  c=api(op,d=d);catalogs.append(c)
  assert 'showCode' not in c and 'importQueue' not in c and c['collections'][0]['products']==[s['products'][0]['id']]
  assert 'fas:couch' in c['collectionArt']
  status=dict(slug=slug,device=d['uuid'],content='ready',version=c['version'],leads=0,analytics=0,dataError=False)
  assert api('status',status,d)['version']==c['version']
  for kind in ['analytics','contact']:
   row=dict(kind=kind,slug=slug,device=d['uuid'],id=str(uuid.uuid4()),ts=int(time()*1000)-n*86400000,start=int(time()*1000)-n*86400000,requested=[],views=[],email='Example@example.org',tracking=False,consent=True)
   for _ in range(2):assert api('visit',row,d)['ok']
 assert catalogs.count(c)==4 and len(admin('visits&show='+slug))==8
 api('visit',row,ds[0],expected=403)
 assert access(d,'blocked')['ok']
 assert api(op,d=d,expected=403)['blocked']
 api('visit',row,d,expected=403)
 api('status',status,d,expected=403)
 assert api(op,d=ds[0])==c
 assert access(d,'approved')['ok']
 assert api(op+'&version='+str(c['version']),d=d)['unchanged']
 print('PASS approvals, 4 display IDs, catalog parity, protected visitors, contact retries, block and restore, icon and product membership')
if __name__=='__main__':check()
