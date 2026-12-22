from client import api, admin, uuid, secrets, time, allow_displays

s = next(x for x in admin() if x['slug']=='milan-2027')
slug = 'qa-'+uuid.uuid4().hex
s.pop('survey',None)
levels = [dict(score=60,name='Key ring'),dict(score=150,name='Tote bag')]
games = dict(puzzle=True, match=True, twentyOne=True, pairs=8, hands=5,items=[],
             levels=dict(match=levels, puzzle=levels, twentyOne=levels))
s.update(slug=slug,title='Prizes test',version=0,games=games)
for bad in [dict(hands=1),dict(levels={'puzzle':levels+levels}),dict(levels={'match':[dict(score=0,name='Bad')]})]:
    api('save',dict(s,games=dict(games,**bad)),admin=True,expected=400)
s=admin('save',s)
allow_displays(slug,2)
def register():
    d=dict(uuid=str(uuid.uuid4()),slug=slug,secret=secrets.token_hex(32))
    d['number']=api('register',dict(uuid=d['uuid'],slug=slug,code=s['showCode']),d)['number']
    return d
a,b=register(),register()
assert api('kiosk&show='+slug,d=a)==api('kiosk&show='+slug,d=b)
def send(d,game,results):
    return dict(kind='prize',slug=slug,id=str(uuid.uuid4()),visit=str(uuid.uuid4()),version=s['version'],
                game=game,results=results,device=d['uuid'],prize='Not awarded',score=9999,ts=int(time()*1000))
def report():
    return admin('prizes&show='+slug)
for game,results in [('match',[7]),('puzzle',[0]),('twentyOne',[6]),('twentyOne',[2]),('match',[16])]:
    api('visit',send(a,game,results),a,expected=400)
api('prizes&show='+slug,d=a,expected=403)
assert report()==[]
row=send(a,'twentyOne',[3])
win=send(b,'match',[8,16])
puzzle=send(a,'puzzle',[120,240])
admin('save',dict(s,games=dict(games,levels={})))
for d,v in [(a,row),(a,row),(b,win),(a,puzzle)]:
    assert api('visit',v,d)['ok']
rows=report()
assert len(rows)==3
assert sorted((r['station'],r['score'],r['prize']) for r in rows)==[(1,60,'Key ring'),(1,150,'Tote bag'),(2,150,'Tote bag')]
api('visit',dict(row,id=str(uuid.uuid4())),a,expected=409)
code=row['id'].replace('-','')[:12].upper()
cmd=dict(slug=slug,code=code)
api('collect-prize',cmd,d=a,expected=403)
assert admin('collect-prize',cmd)['ok']
api('collect-prize',cmd,admin=True,expected=409)
api('visit',row,a)
assert admin('prizes&show='+slug+'&code='+code)[0]['collected']
print('PASS three scores, two displays, delayed sync, prize levels, retries and one-time collection')
