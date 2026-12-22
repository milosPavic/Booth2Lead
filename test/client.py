import uuid,secrets,json,urllib.request as u
from urllib.error import HTTPError
from time import time
from pathlib import Path
from http.cookiejar import CookieJar
import os
port=int(os.getenv('B2L_TEST_PORT','8768'))
URL=f'http://127.0.0.1:{port}/'
workspace=u.build_opener(u.ProxyHandler({}),u.HTTPCookieProcessor(CookieJar()))
# Fail closed before any write, even if another process is on the test port.
with workspace.open(u.Request(URL+'api.php?op=account', headers={'X-Studio':'1'}), timeout=5) as response:
 if response.getheader('X-Booth2Lead-Test') != '1':
  raise RuntimeError('Start test/Start-Test.cmd. Refusing to run against a non-test database.')
def api(op,body=None,d=None,admin=False,expected=200):
 path='api.php?op='+op if admin else 'app/ajax.php?op='+op
 headers={'X-Studio' if admin else 'X-Booth':'1','Content-Type':'application/json'}
 if d:headers.update({'X-Display-Key':d['secret'],'X-Show':d['slug']})
 try:
  result=(workspace.open if admin else u.urlopen)(u.Request(URL+path,headers=headers,data=json.dumps(body).encode() if body is not None else None))
  assert expected==200,(op,expected)
  return json.load(result)
 except HTTPError as e:
  error=e.read()
  assert expected==e.code,(op,e.code,error)
  return json.loads(error)
def admin(op='',body=None):return api(op,body,admin=True)
admin('login',json.loads((Path(__file__).parent/'data'/'runner.json').read_text()))
def access(d,state):
 result=admin('display-status&show='+d['slug'])
 entry=next(x for x in result['devices'] if x['number']==d['number'])
 return admin('access',dict(slug=d['slug'],number=d['number'],previous=entry['state'],challenge=entry['challenge'],decision=state))

def allow_displays(slug, count):
 import subprocess
 subprocess.run(['php',str(Path(__file__).parent/'slots-fixture.php'),slug,str(count)],check=True)

def unlock(page, show):
    gate=page.locator('#staffGate')
    gate.wait_for(state='visible')
    page.keyboard.type(show['showCode'])
    page.keyboard.press('Enter')
    gate.wait_for(state='detached',timeout=10000)
