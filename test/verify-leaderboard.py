"""Two players and a separate scoreboard on an isolated test show."""
import json, os, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import admin, allow_displays, uuid, URL, unlock, access

here = Path(__file__).parent
errors = []
slug = 'qa-'+uuid.uuid4().hex
seed = next(x for x in admin() if x['slug']=='milan-2027')
seed.pop('survey',None)
s = admin('save',dict(seed,slug=slug,title='Milan Design Week 2027',version=0,
    games=dict(enabled=True,puzzle=True,match=True,twentyOne=True,pairs=8,items=[]),
    modules=dict(checkin=False,badge=False,basket=True,analytics=True),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))
directory = here/'data'/'shows'/s['showId']
live = directory/'live'
allow_displays(slug,4)

def shot(p, name):
    if os.getenv('B2L_TEST_SHOTS'):
        p.screenshot(path=str(Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png')))

def new_page(w=1280,h=720):
    p = browser.new_context(has_touch=True,viewport=dict(width=w,height=h)).new_page()
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(8500)
    return p

def pair(board=False,desktop=False):
    p = new_page()
    p.goto(URL+'app/'+('#desktop' if desktop else ''))
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').click()
    expect(p.locator('.displayModes')).to_be_visible(timeout=30000)
    if board:
        p.locator('label:has(input[value=board])').tap()
        expect(p.locator('input[name=scoresOnly]')).to_have_count(0)
        expect(p.locator('[name=boardView]')).to_have_value('all')
        p.locator('[name=boardView]').select_option('rotate')
        shot(p,'board-mode')
    p.locator('#openReadyShow' if desktop else '#startShow').click()
    expect(p.locator('.boardSignal')).to_have_text('Live',timeout=20000)
    assert p.locator('.liveBoard').get_attribute('data-mode')==('screen' if board else 'idle')
    return p

def win(p, name, last, offline=False):
    p.locator('.boardPrompt').tap()
    p.locator('[data-act="begin:games"]').tap()
    p.evaluate('() => {shuffle = v => v.slice()}')
    p.locator('[data-game=match]').tap()
    if offline: p.context.set_offline(True)
    p.evaluate("""()=>{const cards=document.querySelectorAll('.match button');
        for(let i=0;i<8;i++){cards[i].click();cards[i+8].click()}}""")
    expect(p.locator('[data-share-score]')).to_be_visible()
    shot(p,'board-win')
    p.locator('[data-share-score]').tap()
    p.locator('.scoreForm [name=nickname]').fill(name)
    p.locator('.scoreForm [name=surname]').fill(last)
    p.locator('.scoreForm input').last.blur()
    p.locator('.scoreForm strong').click()
    shot(p,'board-name')
    p.locator('.scoreForm button[type=submit]').click()
    expect(p.locator('.scoreSaved')).to_be_visible()
    p.locator('.gameResult [data-back]').tap()
    p.locator('[data-act=standings]').tap()
    expect(p.locator('[data-mode=visit]')).to_be_visible()
    p.locator('[data-act=backGames]').tap()
    p.locator('[data-act=finish]').tap()
    expect(p.locator('[data-mode=idle]')).to_be_visible()
    assert p.evaluate('!session && !visitorNav.states.has("games")')

with sync_playwright() as engine:
    browser = engine.chromium.launch(channel='chrome',headless=True)
    e = new_page(1420,890)
    assert e.request.post(URL+'api.php?op=login',headers={'X-Studio':'1'},
        data=(here/'data'/'runner.json').read_text()).ok
    def settings(tab): e.goto(URL+'studio.php?show='+slug+'&page='+tab)
    def save(button):
        with e.expect_response('**/api.php?op=save') as r: e.locator(button).click()
        assert r.value.ok,r.value.text()[:100]
        e.wait_for_function('v=>show.version===v',arg=r.value.json()['version'])
    settings('leaderboard')
    e.locator('input[name=leaderboard]').check()
    save('#moduleForm button[type=submit]')
    settings('attract')
    e.locator('[data-act="setIdle:leaderboard"]').click()
    save('#saveLoop')
    s = e.evaluate('show')
    assert json.loads((directory/'content'/'app.json').read_text('utf8'))['attract']['mode']=='leaderboard'
    e.locator('[data-act=preview]').click()
    expect(e.locator('.boardSignal')).to_have_text('Preview')
    e.locator('[data-act=exitpreview]').click()
    b = pair(True)
    expect(b.locator('.boardPrompt')).to_have_count(0)
    b.locator('.boardHeading h1').tap()
    b.locator('.boardStandings').tap()
    expect(b.locator('[data-mode=screen]')).to_be_visible()
    assert b.evaluate('!session && visitorNav.current.name==="leaderboard"')
    b.reload()
    expect(b.locator('input[value=board]')).to_be_checked(timeout=18000)
    expect(b.locator('[name=scoresOnly]')).to_have_count(0)
    expect(b.locator('[name=boardView]')).to_have_value('rotate')
    b.locator('#startShow').click()
    expect(b.locator('[data-mode=screen]')).to_be_visible()
    a = pair(desktop=True)
    c = pair()
    assert a.evaluate('show')['games']==b.evaluate('show')['games']==c.evaluate('show')['games']
    assert admin('visits&show='+slug)==[]
    # A periodic check with current content should only send one status.
    b.wait_for_function('!syncing && !checking && !reporting')
    checked = []
    b.on('request',lambda req:checked.append(req.url) if 'op=kiosk' in req.url else None)
    with b.expect_response('**/ajax.php?op=status') as response:
        b.evaluate('() => {updateOnStart=true; reconnect(true)}')
    assert response.value.ok and response.value.json()['version']==s['version']
    b.wait_for_function('!reporting && !checkOnReport')
    assert not checked,checked
    print('PASS settings, preview, first setup, remembered role, identical games, no synthetic visits')
    win(a,'Alex','Taylor',True)
    a.wait_for_function('async()=> (await BoothSync.queue(key)).scores===1')
    win(c,'Jamie','King')
    expect(b.locator('.boardPrompt')).to_have_count(0)
    b.locator('[data-board-game=match]').tap()
    expect(b.locator('.boardList')).to_contain_text('Jamie K.',timeout=15500)
    assert 'Alex' not in b.locator('.boardList').inner_text()
    b.locator('.boardList li').first.tap()
    expect(b.locator('[data-mode=screen]')).to_be_visible()
    assert b.evaluate('!session')
    print('PASS dedicated leaderboard stays on scores after touching a result')
    a.context.set_offline(False)
    expect(b.locator('.boardList')).to_contain_text('Alex T.',timeout=17000)
    b.context.set_offline(True)
    expect(b.locator('.boardSignal')).to_contain_text('Offline')
    expect(b.locator('.boardList li')).to_have_count(2)
    b.context.set_offline(False)
    expect(b.locator('.boardSignal')).to_have_text('Live')
    print('PASS win, consent, kiosk view, offline recovery, fresh results and network indicator')
    row = dict(id=str(uuid.uuid4()),name='Morgan',game='match',kind='score',value=11,version=s['version'],ts=1)
    send = """row=>postVisitor('visit',{...row,slug:key,device:device.uuid})"""
    for _ in range(2): assert a.evaluate(send,row)['ok']
    assert a.evaluate(send,dict(row,value=13))['ok']
    res = b.evaluate("()=>postVisitor('leaderboard',{slug:key,device:device.uuid})")
    assert len(res['boards']['match'])==3 and res['boards']['match'][-1]=={'name':'Morgan','score':73}
    assert not any(x in json.dumps(res) for x in ['King','Taylor','email','station','slug','device','uuid'])
    for i,name in enumerate(['Mia','Riley D.','Jordan','Sam W.','Emma','Noah','Leo']):
        assert a.evaluate(send,dict(row,id=str(uuid.uuid4()),name=name,value=13+i))['ok']
    b.locator('[data-board-game=match]').click()
    expect(b.locator('.boardList li')).to_have_count(8,timeout=14000)
    for w,h in [(1280,720),(720,1280),(390,844),(320,640),(844,390),(1920,1080)]:
        b.set_viewport_size(dict(width=w,height=h))
        frame=b.locator('.liveBoard').bounding_box()
        assert abs(frame['x'])<1 and abs(frame['width']-w)<1,frame
        bounds=b.locator('.boardList li').last.bounding_box()
        assert bounds['y']+bounds['height']<=h+1,(w,h,bounds)
        assert b.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if w in (1280,720,390): shot(b,'board-'+str(w))
    assert len(list((live/'scores').glob('*.json')))==10
    logged = (live/'analytics.log').read_text(encoding='utf8').splitlines()
    assert len(logged)==2 and all(json.loads(row)['games'][0]['complete'] for row in logged)
    assert not any(name in ''.join(logged) for name in ['Alex','Jamie','Taylor','King'])
    assert len(admin('visits&show='+slug))==2
    stats=admin('dashboard')[slug]
    assert stats['visits']==2 and stats['devices']==3 and stats['current']==3,stats
    # The idle role returns to the entrance on touch and resets an abandoned visit.
    a.locator('.boardPrompt').tap()
    a.locator('[data-act="begin:games"]').tap()
    a.locator('[data-act=standings]').tap()
    a.evaluate("() => {show.attract.seconds=5;show.attract.promptAfter=0;idle()}")
    expect(a.locator('[data-mode=idle]')).to_be_visible(timeout=8500)
    assert a.evaluate('!session && basket.length===0 && !visitorNav.states.has("games")')
    # The display keeps its role through auto updates and switching shows still needs the code.
    b.wait_for_function('!syncing && !checking')
    b.keyboard.press('F4')
    unlock(b,s)
    expect(b.locator('input[value=board]')).to_be_checked(timeout=13000)
    b.locator('#startShow').click()
    expect(b.locator('.boardSignal')).to_have_text('Live')
    b.wait_for_function('!syncing && !checking')
    b.keyboard.press('F4')
    unlock(b,s)
    b.locator('label:has(input[value=show])').tap()
    b.locator('#startShow').click()
    expect(b.locator('[data-mode=idle]')).to_be_visible()
    b.locator('.boardStandings').tap()
    expect(b.locator('[data-act="begin:games"]')).to_be_visible()
    b.evaluate('() => {show.attract.tap="start";returnToIdle()}')
    b.locator('.boardHeading h1').tap()
    b.wait_for_function('visitorNav.current.name !== "leaderboard" && visitorNav.current.name !== "welcome"')
    b.evaluate("() => {returnToIdle()}")
    expect(b.locator('[data-mode=idle]')).to_be_visible()
    print('PASS only Show uses the interactive idle board with the configured entry')
    device=b.evaluate('({slug:key,number:device.number,uuid:device.uuid})')
    grant=live/'devices'/(device['uuid']+'.json')
    assert grant.is_file()
    assert device['slug']==s['showId']
    access(dict(device,slug=slug),'blocked')
    assert not grant.exists()
    expect(b.locator('#showMenu')).to_be_visible(timeout=13500)
    print('PASS idle reset, staff gate, persisted role and revocation')
    assert not errors,errors
    print('PASS JSON scores, idempotent retries, top 8, anonymous files and portrait/landscape layouts')
    browser.close()
