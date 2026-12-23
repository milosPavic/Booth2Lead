import json
from pathlib import Path
from client import api, admin, access, URL, uuid, secrets, time
s=next(x for x in admin() if x['slug']=='milan-2027')
slug='survey-'+str(uuid.uuid4())
def form(mode='tab'):
 return dict(title='Your feedback',enabled=True,placement=mode,questions=[
 dict(type='rating',prompt='How would you rate your visit?',required=True,options=[]),
 dict(type='single',prompt='Which product did you like most?',required=False,options=['Linea Armchair','Halo Pendant','Shell Chair']),
 dict(type='multi',prompt='What are you interested in?',required=False,options=['Lighting','Furniture','Design']),
 dict(type='text',prompt='Any suggestions?',required=False,options=[])])
s.update(slug=slug,title='Survey Test',version=0,survey=form())
s=admin('save',s)
directory=Path(__file__).parent/'data'/'shows'/s['showId']
assert (directory/'content'/'versions'/str(s['version'])/'editor.json').is_file()
assert (directory/'content'/'forms'/(s['survey']['revision']+'.json')).is_file()
dev=dict(uuid=str(uuid.uuid4()),slug=slug,secret=secrets.token_hex(32))
dev['number']=api('register',dict(uuid=dev['uuid'],slug=slug,code=s['showCode']),dev)['number']
def cat():return api('kiosk&show='+slug,d=dev)
def respond(a,rev=None):
 return dict(kind='survey',slug=slug,id=str(uuid.uuid4()),device=dev['uuid'],ts=int(time()*1000),revision=rev or s['survey']['revision'],answers=a,email='not-stored@example.invalid',name='redact',badge='redact')
def report():return admin('survey-results&show='+slug)
assert cat()['survey']==s['survey']
assert cat()['media'] and cat()['products']
api('survey-results&show='+slug,d=dev,expected=403)
old=respond([5,0,[0,2],'=not a formula'])
for a in [[None,None,None,None],[6,1,[],None],[1,4,[],None],[3,0,[2,2],None],[3,0,[5],None],[3,0,[2],'z'*501],[3,1,[{}],None],[3,0,[1]]]:
 api('visit',respond(a),dev,expected=400)
api('visit',respond([1,1,[],None],'bad'),dev,expected=400)
assert not report()[0]['responses']
s['survey']=form('only')
s=admin('save',s)
assert not cat()['media'] and not cat()['products'] and not cat()['collections'] and not cat()['modules']['basket'] and not cat().get('games')
assert s['media'] and s['products']
s['survey']['questions'][0]['prompt']='How would you rate our service?'
s=admin('save',s)
assert cat()['survey']['revision']!=old['revision']
r=respond([4,1,[0,1],'čćšđž'])
api('visit',r,dev)
s['survey']['enabled']=False
s=admin('save',s)
assert 'survey' not in cat() and cat()['media']
for retry in range(3):api('visit',old,dev)
assert len(list((directory/'live'/'responses').glob('*/*.json')))==2
assert len(list((directory/'content'/'forms').glob('*.json')))==2
stored=json.loads((directory/'live'/'responses'/old['id'][:2]/(old['id']+'.json')).read_text('utf8'))
assert set(stored)=={'station','ts','revision','answers','channel','received'} and stored['channel']=='kiosk' and stored['received']>0 and stored['answers']==old['answers']
versions=report()
assert len(versions)==2 and len(versions[1]['responses'])==1 and len(versions[0]['responses'])==1
assert versions[1]['responses'][0]['answers']==old['answers'] and versions[0]['responses'][0]['answers']==r['answers']
assert 'redact' not in str(versions) and 'not-stored' not in str(versions) and 'device' not in str(versions)
assert not admin('visits&show='+slug)
summary=dict(slug=slug,device=dev['uuid'],version=s['version'],content='ready',leads=0,analytics=0)
assert api('status',dict(summary,surveys=2),dev)['dataSyncedAt'] is None
status=admin('display-status&show='+slug)['devices'][0]
assert status['surveys']==2 and status['last_survey'] and not status['drained']
assert api('status',dict(summary,prizes=1),dev)['dataSyncedAt'] is None
assert admin('dashboard')[slug]['pending']==1
assert api('status',dict(summary,dataError=True),dev)['dataSyncedAt'] is None
assert admin('dashboard')[slug]['uploadError']
receipt=api('status',dict(summary,content='failed'),dev)
assert receipt['dataSyncedAt']==receipt['serverTime']
assert admin('display-status&show='+slug)['devices'][0]['drained']==receipt['dataSyncedAt']
assert admin('dashboard')[slug]['confirmed']==1
access(dev,'blocked')
api('visit',old,dev,expected=403)
s['survey']=form('start')
s=admin('save',s)
print(f"PASS survey standalone, 4 question types and invalid answers, old offline forms, idempotency, anonymous results, pending counts, access controls. {URL}?show={slug}&page=survey")
