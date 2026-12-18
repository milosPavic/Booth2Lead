import uuid,secrets,json,urllib.request as u
from urllib.error import HTTPError
from time import time
URL='http://127.0.0.1:8768/'
# Fail closed before any write, even if another process is on the test port.
with u.urlopen(u.Request(URL+'api.php', headers={'X-Studio':'1'}), timeout=5) as response:
 if response.getheader('X-Booth2Lead-Test') != '1':
  raise RuntimeError('Start test/Start-Test.cmd. Refusing to run against a non-test database.')
def api(op,body=None,d=None,admin=False,expected=200):
 path='api.php?op='+op if admin else 'pwa/api.php?op='+op
 headers={'X-Studio' if admin else 'X-Booth':'1','Content-Type':'application/json'}
 if d:headers.update({'X-Display-Key':d['secret'],'X-Show':d['slug']})
 try:
  result=u.urlopen(u.Request(URL+path,headers=headers,data=json.dumps(body).encode() if body is not None else None))
  assert expected==200,(op,expected)
  return json.load(result)
 except HTTPError as e:
  error=e.read()
  assert expected==e.code,(op,e.code,error)
  return json.loads(error)
def admin(op='',body=None):return api(op,body,admin=True)
def access(d,state):
 result=admin('display-status&show='+d['slug'])
 entry=next(x for x in result['devices'] if x['number']==d['number'])
 return admin('access',dict(slug=d['slug'],number=d['number'],previous=entry['state'],challenge=entry['challenge'],decision=state))
