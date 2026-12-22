"""Install test modules in a temporary copy, leaving both working sites untouched."""
import json, os, shutil, socket, subprocess, tempfile, time
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from client import admin, allow_displays, uuid, URL

root=Path(__file__).resolve().parents[1]
seed=next(s for s in admin() if s['slug']=='milan-2027')
seed.pop('survey',None)
slug='qa-'+uuid.uuid4().hex
show=admin('save',dict(seed,slug=slug,version=0,title='Visitor modules',
    modules=dict(checkin=False,badge=False,basket=True,analytics=True),
    branding=dict(background='#fbfaf8',ink='#191b20',button=seed['accent'],logo='',layout='showcase',
        headingFont='inter',subtitleFont='inter',bodyFont='inter',customFonts=[]),
    games=dict(enabled=True,puzzle=True,match=True,twentyOne=True,items=[],pairs=8),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))
allow_displays(slug,2)
errors=[]

def fixture(folder):
    web=Path(folder)/'code'
    shutil.copytree(root/'code',web,ignore=shutil.ignore_patterns('*.local.*','__pycache__'))
    # The real test storage helper chooses the test database for this CLI server.
    (web/'storage.php').write_text('<?php require_once '+json.dumps((root/'code/storage.php').as_posix())+';',encoding='utf8')
    schema=json.loads((web/'schema.json').read_text('utf8'))
    for key,title in [('agenda','Agenda'),('info','Info')]:
        schema['modules'].append(dict(name=key,title=title,icon='book-open',description='QA only',visitor=True,
            fields=[dict(name='message',type='textarea',title='Message',required=True)]))
    (web/'schema.json').write_text(json.dumps(schema),encoding='utf8')
    (web/'modules').mkdir(exist_ok=True)
    (web/'modules/agenda.js').write_text("""
        hooks.render = ({values,ctx}) => btn('count',esc(values.message)) + '<p>'+(ctx?.state.count||0)+'</p>';
        hooks.onShow = ctx => ctx.onAction('count', () => {
            ctx.state.count=(ctx.state.count||0)+1;
            visitorNav.refresh();
        });
        hooks.onHide = () => {window.agendaHides=(window.agendaHides||0)+1};
        hooks.onReset = () => {window.agendaResets=(window.agendaResets||0)+1};
    """,encoding='utf8')
    return web

def tap(p,action):
    p.locator('[data-act="'+action+'"]').first.tap()

def page(ctx):
    p=ctx.new_page()
    p.set_default_timeout(8500)
    p.on('pageerror',lambda e: errors.append(str(e)))
    return p

def verify(url):
    with sync_playwright() as engine:
        browser=engine.chromium.launch(channel='chrome',headless=True)
        studio=browser.new_context(has_touch=True,viewport=dict(width=1366,height=850))
        res=studio.request.post(url+'api.php?op=login',headers={'X-Studio':'1'},
            data=(root/'test/data/runner.json').read_text())
        assert res.ok and res.headers.get('x-booth2lead-test')=='1'
        e=page(studio)
        def open_settings(name):
            e.goto(url+'studio.php?show='+slug+'&page='+name)
            form=e.locator('#moduleForm')
            expect(form).to_be_visible()
            return form
        def save(form):
            v=e.evaluate('show.version')
            with e.expect_response('**/api.php?op=save') as saved:
                form.locator('button[type=submit]').click()
            assert saved.value.ok,saved.value.text()[:140]
            e.wait_for_function('v=>show.version>v',arg=v)
        form=open_settings('agenda')
        expect(form.locator('[name=agenda]')).not_to_be_checked()
        tap(e,'preview')
        expect(e.locator('[data-act="begin:agenda"]')).to_have_count(0)
        tap(e,'exitpreview')
        for name in ('agenda','info'):
            form=open_settings(name)
            form.locator('[name='+name+']').check()
            form.locator('[name=message]').fill('Test <b>'+name+'</b>')
            save(form)
        # Try a kiosk with only a new tab and a survey in the preview, without saving it.
        assert e.evaluate("""() => {
            const original = show;
            try {
                show = {...show, products:[], media:[], games:{enabled:false},
                    modules:{agenda:true}, survey:{enabled:true,placement:'tab',
                        questions:[{type:'text',prompt:'Test'}]}};
                if (standAloneSurvey() || firstPage(show, availableItems()) !== 'agenda') return false;
                show.survey.placement = 'only';
                if (!standAloneSurvey() || visitorNav.resolve('?page=agenda', availableItems())) return false;
                show.modules.agenda = false;
                show.survey.placement = 'tab';
                return standAloneSurvey() && visitorScreen(show, show.branding, true, true).includes('visitorSurvey');
            } finally { show = original; }
        }""")
        for flag in [None,'true']:
            data=e.evaluate('show')
            data['modules']['agenda']=flag
            assert studio.request.post(url+'api.php?op=save',headers={'X-Studio':'1'},data=data).status==400
        for message in ('   ', 'x'*501):
            data=e.evaluate('show')
            data['moduleContent']['agenda']['message']=message
            assert studio.request.post(url+'api.php?op=save',headers={'X-Studio':'1'},data=data).status==400
        tap(e,'preview')
        tap(e,'begin:info')
        expect(e.locator('.moduleBody p')).to_have_text('Test <b>info</b>')
        tap(e,'browse:agenda')
        expect(e.locator('.moduleBody button')).to_have_text('Test <b>agenda</b>')
        assert not admin('visits&show='+slug)
        screens=[]
        for n,(w,h) in enumerate([(1366,768),(390,844)],1):
            ctx=browser.new_context(has_touch=True,viewport=dict(width=w,height=h))
            p=page(ctx)
            screens.append(p)
            p.goto(url+'app/')
            p.locator('#pairCode').fill(show['showCode'])
            p.locator('#pairGo').tap()
            expect(p.locator('#deviceNumber')).to_have_text(str(n),timeout=35000)
            p.wait_for_function('!checking && !syncing')
            ctx.set_offline(True)
            p.reload()
            p.locator('#startShow').tap()
            expect(p.locator('.showTile')).to_have_count(5)
            tap(p,'begin:agenda')
            expect(p.locator('.catalogBar h1')).to_have_text('Agenda')
            assert p.url.endswith('?page=agenda')
            expect(p.locator('.visitorTabs .btn.dark')).to_have_text('Agenda')
            expect(p.locator('.moduleBody button')).to_have_text('Test <b>agenda</b>')
            tap(p,'count')
            tap(p,'browse:info')
            assert p.evaluate('agendaHides')==1
            expect(p.locator('.moduleBody p')).to_have_text('Test <b>info</b>')
            tap(p,'browse:agenda')
            expect(p.locator('.moduleBody p')).to_have_text('1')
            tap(p,'count')
            expect(p.locator('.moduleBody p')).to_have_text('2')
            tap(p,'finish')
            p.wait_for_function('!session && !visitorNav.states.has("agenda")')
            assert p.evaluate('agendaHides===2 && agendaResets>=1')
            p.wait_for_function('async()=>!syncing && (await BoothSync.queue(key)).analytics===1')
        assert not admin('visits&show='+slug)
        for p in screens:
            p.context.set_offline(False)
            p.wait_for_function('async()=>!syncing && !(await BoothSync.queue(key)).analytics',timeout=24000)
        deadline=time.monotonic()+8
        while True:
            visits=admin('visits&show='+slug)
            if len(visits)==2: break
            assert time.monotonic()<deadline,[(v['station'],v.get('moduleOpens')) for v in visits]
            time.sleep(.12)
        assert {v['station'] for v in visits}=={1,2}
        assert all(v['kind']=='analytics' and v['moduleOpens']==dict(agenda=2,info=1) for v in visits)
        e.goto(url+'studio.php?show='+slug+'&page=analytics')
        expect(e.locator('tr').filter(has_text='Agenda')).to_have_text('Agenda24')
        form=open_settings('agenda')
        form.locator('[name=agenda]').uncheck()
        save(form)
        p=screens[0]
        expect(form.locator('[name=agenda]')).not_to_be_checked()
        p.wait_for_function('!checking && !syncing')
        p.keyboard.press('F5')
        expect(p.locator('[data-act="begin:agenda"]')).to_have_count(0,timeout=16000)
        assert p.evaluate("""!show.moduleContent?.agenda && !visitorNav.resolve('?page=agenda',availableItems())""")
        assert not errors,errors
        browser.close()
    print('PASS registry, editor, validation, preview, five tabs, two offline profiles, hooks, reset, anonymous counts and disabled route')

with tempfile.TemporaryDirectory() as tmp:
    web=fixture(tmp)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        address='127.0.0.1:'+str(sock.getsockname()[1])
    with subprocess.Popen(['php','-d','disable_functions=mail,curl_init','-S',address,'-t',str(web),
            str(web/'devp/router.php')],env=dict(os.environ,B2L_TEST='1'),stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)) as server:
        try:
            time.sleep(.5)
            assert server.poll() is None
            verify('http://'+address+'/')
        finally:
            server.terminate()
