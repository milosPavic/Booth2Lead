"""A file-only display service with three PHP processes and no database."""
import concurrent.futures, contextlib, hashlib, json, os, secrets, shutil
import socket, subprocess, tempfile, time, urllib.request, uuid
from pathlib import Path
from urllib.error import HTTPError

src = Path(__file__).resolve().parents[1]/'code'
device = str(uuid.uuid4())
route = str(uuid.uuid4())
secret = secrets.token_hex(32)
slug = 'qa-json'
entry = dict(slug=slug, device=device)
with tempfile.TemporaryDirectory() as temp, contextlib.ExitStack() as stack:
    root = Path(temp)
    site = root/'code'
    (site/'app').mkdir(parents=True)
    for name in ('app/api.php','app/ajax.php','api-bootstrap.php','app/paths.php','schema.json','module-registry.php','api.php','storage.php','show-files.php','display-runtime.php','survey.php','game-rules.php','prizes.php','leaderboard.php','devp/settings.php'):
        (site/name).parent.mkdir(exist_ok=True)
        shutil.copyfile(src/name,site/name)
    (site/'database.php').write_text("<?php function boothDatabase(){throw new Exception('SQL called');}")
    # Start with the older, flat folder layout for the first publication.
    data = root/'shows'/('show-'+slug)
    (data/'devices').mkdir(parents=True)
    (data/'rules').mkdir()
    def grant(uid, number):
        (data/'devices'/(uid+'.json')).write_text(json.dumps(dict(uuid=uid,route=route,number=number,
            challenge='ef1972',digest=hashlib.sha256(secret.encode()).hexdigest())))
    grant(device,1)
    games = ['puzzle','match','twentyOne']
    photo = 'a'*32+'.jpg'
    (data/'media').mkdir()
    (data/'media'/photo).write_bytes(b'abcdefgh')
    catalog = dict(slug=slug,version=1,modules={'leaderboard':True,'analytics':True},
        media=[{'src':'api.php?file='+photo}],games={g:True for g in games})
    revision='d'*32
    catalog['survey']=dict(enabled=True,title='Repeatable test',placement='tab',revision=revision,
        questions=[dict(type='text',required=True,prompt='Feedback',options=[]) for _ in range(3)])
    (root/'catalog.json').write_text(json.dumps(catalog))
    subprocess.run(['php','-r', "require 'code/storage.php'; require 'code/show-files.php'; showUuid('qa-json','"+route+"'); require 'code/leaderboard.php'; require 'code/survey.php';"
        "publishAppSettings(json_decode(file_get_contents('catalog.json'),true));"], cwd=root, check=True)
    assert not (data/'devices').exists()
    data=root/'shows'/route
    content = data/'content'
    data = data/'live'
    assert {p.name for p in data.parent.iterdir() if p.is_dir()}=={'content','live','media'}
    def snapshot(folder):
        return {p.relative_to(folder):(p.stat().st_mtime_ns,p.read_bytes()) for p in folder.rglob('*') if p.is_file()}
    published = snapshot(content)
    assert (content/'forms'/(revision+'.json')).is_file()
    assert (content/'versions'/'1'/'catalog.json').is_file()
    assert not list(content.rglob('*.lock'))
    assert (data/'devices'/(device+'.json')).is_file()
    assert json.loads((content/'rules'/'1.json').read_text())==dict(ranked=games,pairs=12,hands=5)
    servers = []
    for _ in range(3):
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0))
            address = '127.0.0.1:'+str(sock.getsockname()[1])
        proc = stack.enter_context(subprocess.Popen(['php','-S',address,'-t',str(site),str(site/'app/api.php')],
            env=dict(os.environ,B2L_TEST='0',B2L_SHOW=''),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)))
        stack.callback(proc.terminate)
        servers.append('http://'+address+'/app/'+route+'/ajax.php?op=')
    time.sleep(.45)
    def invoke(i, body=None, expected=200, key=secret):
        u = servers[i%3]+('visit' if body else 'leaderboard')
        req = urllib.request.Request(u,headers={'X-Booth':'1','X-Display-Key':key,'X-Show':slug,
            'Content-Type':'application/json'},data=json.dumps({**entry,**(body or {})}).encode())
        try:
            with urllib.request.urlopen(req,timeout=5) as res:
                assert res.status==expected,(res.status,res.read()[:380])
                return json.load(res)
        except HTTPError as err:
            assert err.code==expected,(err.code,expected)
    def request(i,query,row=None,expected=200,uid=device,extra=None,url=None):
        target = (url or servers[i%3].split('?')[0])+'?'+query
        h = {'X-Booth':'1','X-Display-Key':secret,'X-Display-Id':uid,'X-Show':slug,
            'Content-Type':'application/json',**(extra or {})}
        raw = json.dumps(dict(row,slug=h['X-Show'],device=uid)).encode() if row is not None else None
        try:
            with urllib.request.urlopen(urllib.request.Request(target,data=raw,headers=h),timeout=10) as res:
                assert res.status==expected,(res.status,expected)
                return res.read() if query.startswith('file=') else json.load(res)
        except HTTPError as err:
            assert err.code==expected,(err.code,expected,err.read()[:100])
    query='op=kiosk&show='+slug
    # Missing publications must wait for the editor, even with a valid grant.
    status = dict(version=1,content='ready',analytics=0,leads=0)
    for rel,checks in [('app.json',[(query,None),('op=status',status),('op=leaderboard',{})]),
                       ('versions/1/catalog.json',[(query,None)]),
                       ('versions/1/files.json',[('file='+photo,None)])]:
        path=content/rel
        saved=path.with_suffix('.held')
        path.rename(saved)
        before=snapshot(content)
        for q,row in checks:
            request(0,q,row,expected=503)
        assert snapshot(content)==before
        saved.rename(path)
    assert snapshot(content)==published
    print('PASS a paired display cannot create or repair a missing publication')
    assert request(0,query)==catalog
    assert request(0,'op=kiosk&show='+route,extra={'X-Show':route})==dict(catalog,slug=route)
    request(0,query,expected=403,extra={'X-Show':route})
    assert request(1,query+'&version=1')=={'version':1,'unchanged':True}
    assert request(2,'file='+photo,expected=206,extra={'Range':'bytes=2-4'})==b'cde'
    request(2,'file='+'b'*32+'.jpg',expected=404)
    request(0,query+'-other',expected=403)
    request(0,query,expected=403,url=servers[0].split('?')[0].replace(route,str(uuid.uuid4())))
    ok=request(1,'op=status',status,extra={'X-Show':route})
    assert ok['version']==1 and ok['staffRevision']=='ef1972' and ok['dataSyncedAt']
    assert request(2,'op=status',dict(status,scores=5))['dataSyncedAt'] is None
    request(0,'op=status',dict(status,leads=-1),expected=400)
    stored=json.loads((data/'status'/(device+'.json')).read_text())
    assert stored['analytics']==5 and stored['drained']==ok['dataSyncedAt']
    log = data/'analytics.log'
    visit=dict(id=str(uuid.uuid4()),ts=2,kind='analytics',finished=True,tracking=True,
        views=[dict(id='a',seconds=8,email='private')],email='omit@example.org',name='private',badge='private',
        games=[dict(game='match',complete=True,points=74,nickname='private')])
    request(0,'op=visit',dict(visit,finished=False),expected=400)
    assert not log.exists()
    assert request(0,'op=visit',visit)['ok']
    first=log.read_bytes()
    assert first.endswith(b'\n') and first.count(b'\n')==1
    assert b'private' not in first and b'omit@example.org' not in first
    assert request(2,'op=visit',dict(visit,ts=1,views=[]))['ok']
    assert request(1,'op=visit',dict(visit,ts=3,views=[]))['ok']
    other=str(uuid.uuid4())
    grant(other,2)
    request(0,'op=visit',dict(visit,ts=3),uid=other,expected=409)
    assert log.read_bytes()==first
    stats=json.loads(first)
    assert stats['views']==[dict(id='a',seconds=8)] and stats['ts']==2 and stats['station']==1
    assert stats['games']==[dict(game='match',complete=True,points=74)]
    print('PASS no SQL, scoped catalog, media range, status, completed visits only and replay protection')
    def report_counts(expected):
        out=subprocess.check_output(['php','-r',"require 'code/storage.php'; require 'code/show-files.php'; showUuid('qa-json','"+route+"');"
            "echo analyticsCount('qa-json'),' ',iterator_count(analyticsRows('qa-json'));"], cwd=root)
        assert out==f'{expected} {expected}'.encode(),out
    with log.open('ab') as f: f.write(b'{"id":"uncommitted')
    report_counts(1)
    visits=[dict(visit,id=str(uuid.uuid4()),ts=10+i,views=[dict(id='b',title='Line 1\nLine 2 č',seconds=i)]) for i in range(25)]
    def send_visit(i):
        ix=i%len(visits)
        return request(i,'op=visit',visits[ix],uid=other if ix%2 else device)['ok']
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        assert all(pool.map(send_visit,range(3*len(visits))))
    raw=log.read_bytes()
    assert raw.startswith(first) and raw.endswith(b'\n') and b'uncommitted' not in raw
    entries=[json.loads(line) for line in raw.splitlines()]
    assert len(entries)==26 and {r['id'] for r in entries}=={r['id'] for r in [visit,*visits]}
    assert sum(r['station']==2 for r in entries)==12
    assert not (data/'analytics').exists()
    report_counts(26)
    # Snapshot-only older clients must not freeze the first click or change the append log.
    old=dict(visit,id=str(uuid.uuid4()))
    del old['finished']
    for ts in [1,3,2]: assert request(0,'op=visit',dict(old,ts=ts))['ok']
    assert json.loads(next((data/'analytics').glob('*/*.json')).read_text())['ts']==3
    assert log.read_bytes()==raw
    report_counts(27)
    print('PASS partial final line recovery, 3 writers, 25 visits, repeated uploads, historical reports')
    # The same form can be submitted twice by one person. A network retry has
    # the same ID, a second submission a different one. No identity joins.
    response=dict(kind='survey',id=str(uuid.uuid4()),ts=12,revision=revision,answers=['č'*450]*3,
        name='Must not be stored',email='omit@example.invalid',badge='hidden')
    assert len(json.dumps(response)) > 4096
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        assert all(r['ok'] for r in pool.map(lambda i:request(i,'op=visit',response),range(9)))
    assert request(0,'op=visit',dict(response,ts=14))['ok']
    request(0,'op=visit',dict(response,answers=['a','b','c']),expected=409)
    request(0,'op=visit',response,uid=other,expected=409)
    request(0,'op=visit',dict(response,revision='../outside'),expected=400)
    assert request(1,'op=visit',dict(response,id=str(uuid.uuid4())))['ok']
    responses=list((data/'responses').glob('*/*.json'))
    assert len(responses)==2
    for path in responses:
        stored=json.loads(path.read_text('utf8'))
        assert stored.pop('received') > 0
        assert stored==dict(station=1,ts=12,revision=revision,answers=response['answers'],channel='kiosk')
    print('PASS no SQL, two anonymous submissions, concurrent resends and conflicting device protection')
    def write(i):
        row = dict(kind='score',id=str(uuid.uuid4()),name='Jay'+str(i),version=1,game='match',value=i+12)
        assert invoke(i,row)['ok']
        assert invoke(i+1,row)['ok']
        return row
    invoke(0,key=secrets.token_hex(32),expected=403)
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        rows = list(pool.map(write,range(36)))
    assert len(list((data/'scores').glob('*.json')))==36
    table = invoke(0)['boards']['match']
    assert [r['name'] for r in table]==['Jay'+str(i) for i in range(8)]
    assert all(set(r)=={'name','score'} for r in table)
    assert not list(data.rglob('*.tmp'))
    (data/'leaderboard.json').write_text('{')
    assert invoke(1)['boards']['match']==table
    invoke(2,dict(rows[0],name='name@example.org'),expected=400)
    invoke(1,dict(rows[0],value=1),expected=400)
    for game,value,score in [('puzzle',150,80),('twentyOne',3,60)]:
        assert invoke(1,dict(rows[0],id=str(uuid.uuid4()),game=game,value=value,ties=0))['ok']
        assert invoke(2)['boards'][game][0]['score']==score
    print('PASS no SQL, concurrent writes, retries, top 8, rebuild, game scoring and public fields')
    assert snapshot(content)==published
    before=snapshot(data)
    (root/'catalog.json').write_text(json.dumps(dict(catalog,version=2)))
    subprocess.run(['php','-r', "require 'code/storage.php'; require 'code/show-files.php'; showUuid('qa-json','"+route+"'); require 'code/leaderboard.php'; require 'code/survey.php';"
        "publishAppSettings(json_decode(file_get_contents('catalog.json'),true));"], cwd=root, check=True)
    assert snapshot(data)==before
    assert request(0,query)==request(1,query,uid=other)==dict(catalog,version=2)
    assert (content/'versions'/'1'/'catalog.json').is_file()
    assert invoke(2,dict(rows[0],id=str(uuid.uuid4())))['ok']
    assert not (data/'versions').exists() and not (content/'analytics.log').exists()
    print('PASS kiosk traffic leaves content untouched, republishing preserves live data and offline rules')
    # Optional local workload. Use distinct display IDs with a bounded number of clients.
    count = int(os.environ.get('B2L_SIMULATE_DISPLAYS','0'))
    if count:
        ids = [str(uuid.uuid4()) for i in range(count)]
        for i,uid in enumerate(ids): grant(uid,i+3)
        def report(i):
            start=time.perf_counter()
            answer=request(i,'op=status',status,uid=ids[i])
            assert answer['dataSyncedAt'] and answer['version']==2
            return time.perf_counter()-start
        def board(i):
            start=time.perf_counter()
            assert request(i,'op=leaderboard',{},uid=ids[i])['boards']['match']==table
            return time.perf_counter()-start
        for fn in (report,board):
            start=time.perf_counter()
            with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
                elapsed=sorted(pool.map(fn,range(count)))
            total=time.perf_counter()-start
            print(f'PASS {fn.__name__} {count} requests, {total:.2f}s, {count/total:.1f}/s, p95 {1000*elapsed[int(.95*(count-1))]:.1f}ms, 8 clients, 3 PHP processes')
        assert len(list((data/'status').glob('*.json')))==count+1
