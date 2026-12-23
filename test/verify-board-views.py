"""Staff-only TV layout selection on the shared and offline leaderboard."""
import json, os, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import URL, admin, allow_displays, uuid

root = Path(__file__).resolve().parents[1]
seed = json.loads((root/'code/devp/milan-demo.json').read_text('utf8'))
slug = 'qa-'+uuid.uuid4().hex
s = admin('save',dict(seed,slug=slug,version=0))
allow_displays(slug,2)
errors=[]
values = dict(puzzle=[134,155,180], match=[13,17,20], twentyOne=[5,4,3],
              wheel=[0,4,6], scratch=[8,7,6], quiz=[3,2,1], reaction=[332,444,550],
              differences=[1,2,4], productMatch=[0,2,3])
names=['Alex R.', 'Sam', 'Morgan', 'Noah B.', 'Lena', 'Taylor', 'Riley K.', 'Jamie', 'Quinn']

def shot(page,name):
    if os.getenv('B2L_TEST_SHOTS'):
        page.screenshot(path=str(Path(os.environ['B2L_TEST_SHOTS'])/('tv-'+name+'.png')))

def pair(desktop):
    c=browser.new_context(has_touch=True,viewport=dict(width=1280,height=720))
    c.on('page',lambda page:page.on('pageerror',lambda e:errors.append(str(e))))
    p=c.new_page()
    p.set_default_timeout(12000)
    p.goto(URL+'app/'+('#desktop' if desktop else ''))
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').tap()
    expect(p.locator('.displayModes')).to_be_visible(timeout=35000)
    expect(p.locator('[name=boardView]')).to_be_hidden()
    return p

def send(p,game,value,name,local=False):
    row=dict(id=str(uuid.uuid4()),kind='score',game=game,value=value,version=s['version'],
             name=name,ts=int(time.time()*1000),ties=0)
    if local:
        p.evaluate("""async row=>{
          await BoothSync.saveScore({...row,slug:key,device:device.uuid},90);
          dispatchEvent(new CustomEvent('local-score',{detail:row.game}));
        }""",row)
    else:
        assert p.evaluate("row=>postVisitor('visit',{...row,slug:key,device:device.uuid})",row)['ok']

def next_dual(p,button):
    with p.expect_popup() as child:
        p.locator(button).tap()
    board=child.value
    expect(board.locator('.boardSignal')).to_have_text('This PC',timeout=18000)
    return board

def check_single(page,game):
    expect(page.locator('.liveBoard[data-view=single]')).to_be_visible(timeout=18000)
    expect(page.locator('.boardTabs')).to_be_empty()
    expect(page.locator('.boardHeading')).to_have_text('Leaderboard')
    expect(page.locator('.boardSignal')).to_be_hidden()
    assert game not in page.locator('.liveBoard').inner_text()
    assert seed['title'] not in page.locator('.liveBoard').inner_text()

def check_frame(page,w,h):
    page.set_viewport_size(dict(width=w,height=h))
    page.evaluate('()=>document.fonts.ready')
    assert page.evaluate("""() => {
      const visible=el=> {
        const box=el.getBoundingClientRect();
        return !box.width || (box.left>=-1 && box.right<=innerWidth+1 && box.top>=-1 && box.bottom<=innerHeight+1);
      };
      const panels=[...document.querySelectorAll('.boardPodium')];
      return document.documentElement.scrollWidth<=innerWidth+1 &&
        document.documentElement.scrollHeight<=innerHeight+1 &&
        [...document.querySelectorAll('.boardHeading, .boardPodium, .boardList li')].every(visible) &&
        panels.every(panel=>panel.scrollHeight<=panel.clientHeight+1 &&
          panel.scrollWidth<=panel.clientWidth+1 && panel.querySelector('li')?.clientHeight>0);
    }"""),(w,h)

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    a=pair(True)
    a.locator('label:has(input[value=dual])').tap()
    select=a.locator('[name=boardView]')
    expect(select.locator('optgroup option')).to_have_count(9)
    select.select_option('match')
    local=next_dual(a,'#openReadyShow')
    check_single(local,'Match cards')
    expect(a.locator('[data-mode=idle] .boardTabs button')).to_have_count(9)
    b=pair(False)
    b.locator('label:has(input[value=board])').tap()
    expect(b.locator('[name=boardView]')).to_have_value('all')
    shot(b,'chooser')
    b.locator('#startShow').tap()
    expect(b.locator('.boardSignal')).to_have_text('Live',timeout=20000)
    expect(b.locator('.boardPodium')).to_have_count(9)
    expect(b.locator('.boardPodium p')).to_have_count(9)
    shot(b,'empty')
    expect(b.locator('[data-board-game]')).to_have_count(0)
    assert a.evaluate('show.games')==b.evaluate('show.games')
    assert not b.evaluate('session || visitorNav.current.rotate')
    for i,(game,results) in enumerate(values.items()):
        for j,value in enumerate(results):
            send(a,game,value,names[(i+j)%len(names)])
    expect(b.locator('.boardPodium li')).to_have_count(27,timeout=18000)
    expect(b.locator('[data-podium=match] li').first).to_contain_text('Sam')
    for w,h in [(1280,720),(720,1280),(1080,1920),(1920,1080),(3840,2160),
                (390,844),(320,568),(844,390),(1024,768)]:
        check_frame(b,w,h)
        if w in (1280,720,390,1080,844): shot(b,'all-'+str(w))
    b.locator('[data-podium=match] h2').tap()
    expect(b.locator('[data-view=all]')).to_be_visible()
    assert not b.evaluate('session')
    print('PASS all nine games in one view, independent server scores, resolutions and zero visits')

    a.context.set_offline(True)
    send(a,'match',14,'Milan',True)
    expect(local.locator('.boardList')).to_contain_text('Milan')
    send(a,'puzzle',140,'Other',True)
    check_single(local,'Match cards')
    expect(local.locator('.boardList')).to_contain_text('Milan')
    with local.expect_event('close'): a.reload()
    expect(select).to_have_value('match',timeout=18000)
    expect(a.locator('input[value=dual]')).to_be_checked()
    local=next_dual(a,'#startShow')
    expect(local.locator('.boardList')).to_contain_text('Milan')
    check_single(local,'Match cards')
    with local.expect_event('close'): a.reload()
    select.select_option('all')
    local=next_dual(a,'#startShow')
    expect(local.locator('.boardPodium')).to_have_count(9)
    expect(local.locator('[data-podium=puzzle]')).to_contain_text('Other')
    expect(local.locator('[data-podium=match]')).to_contain_text('Milan')
    expect(local.locator('[data-podium=match]')).not_to_contain_text('Sam')
    shot(local,'partial')
    assert local.evaluate('''()=> {
        const headings=[...document.querySelectorAll('.boardPodium h2')].slice(0,3);
        const y=headings.map(h=>h.getBoundingClientRect().top);
        return Math.max(...y)-Math.min(...y)<1;
    }''')
    print('PASS offline pin, another game cannot switch it, saved preference, offline grid after restart')

    b.reload()
    expect(b.locator('[name=boardView]')).to_have_value('all',timeout=18000)
    b.locator('[name=boardView]').select_option('match')
    b.locator('#startShow').tap()
    check_single(b,'Match cards')
    expect(b.locator('.boardList')).to_contain_text('Sam')
    assert not b.evaluate('visitorNav.current.rotate')
    b.context.set_offline(True)
    expect(b.locator('.boardSignal')).to_contain_text('Offline')
    expect(b.locator('.boardList')).to_contain_text('Sam')
    b.context.set_offline(False)
    expect(b.locator('.boardSignal')).to_have_text('Live')
    check_single(b,'Match cards')
    for w,h in [(1280,720),(720,1280),(390,844)]:
        check_frame(b,w,h)
        if w==1280: shot(b,'pinned')
    assert not admin('visits&show='+slug)
    print('PASS dedicated single game and reconnect')
    s['games']['match']=False
    s=admin('save',s)
    expect(b.locator('.boardPodium')).to_have_count(8,timeout=25000)
    expect(b.locator('[data-podium=match]')).to_have_count(0)
    b.reload()
    expect(b.locator('[name=boardView]')).to_have_value('all',timeout=18000)
    for game in values: s['games'][game]=game=='puzzle'
    s=admin('save',s)
    b.reload()
    expect(b.locator('input[value=board]')).to_be_checked(timeout=18000)
    expect(b.locator('[name=boardView]')).to_have_count(0)
    b.locator('#startShow').tap()
    check_single(b,'Puzzle')
    print('PASS safe fallback after removal, one game bypasses picker')
    s['modules']['leaderboard']=False
    s=admin('save',s)
    expect(b.locator('.boardNotice')).to_have_text('Leaderboard unavailable',timeout=20000)
    expect(b.locator('[data-mode=screen]')).to_be_visible()
    assert not b.evaluate('session')
    assert not errors,errors
    print('PASS disabling the board does not open a visitor session')
    browser.close()
