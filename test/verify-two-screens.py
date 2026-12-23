"""One registered PC, two windows, no server at the venue."""
import os
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import admin, uuid, URL, unlock

slug = 'qa-' + uuid.uuid4().hex
seed = next(s for s in admin() if s['slug']=='milan-2027')
seed.pop('survey', None)
s = admin('save', dict(seed, slug=slug, title='Two screens', version=0,
    games=dict(enabled=True, puzzle=True, match=True, pairs=8, items=[]),
    modules=dict(checkin=False, badge=False, basket=True, analytics=True, leaderboard=True),
    attract=dict(mode='leaderboard', seconds=120, mediaId='', filename='', src='', tap='welcome', hint='')))
errors = []
requests = []

def observe(page):
    page.on('pageerror',lambda error: errors.append(str(error)))

def shot(page, name):
    if os.getenv('B2L_TEST_SHOTS'):
        page.screenshot(path=str(Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png')))

def launch(button):
    with p.expect_popup() as child:
        p.locator(button).tap()
    board = child.value
    expect(board.locator('.boardSignal')).to_have_text('This PC',timeout=12000)
    expect(board.locator('.boardPrompt')).to_have_count(0)
    expect(p.locator('.boardPrompt')).to_be_visible()
    return board

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True, args=['--kiosk'],
        ignore_default_args=['--disable-popup-blocking'])
    ctx=browser.new_context(has_touch=True,viewport=dict(width=1280,height=720))
    ctx.on('page', observe)
    ctx.on('request', lambda req: requests.append(req.url) if 'op=leaderboard' in req.url else None)
    p=ctx.new_page()
    p.set_default_timeout(10000)
    p.goto(URL+'app/#desktop')
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').tap()
    expect(p.locator('input[value=dual]')).to_have_count(1,timeout=30000)
    p.locator('label:has(input[value=dual])').tap()
    expect(p.locator('[name=boardView]')).to_have_value('all')
    p.locator('[name=boardView]').select_option('rotate')
    shot(p,'dual-setup')
    # A blocked popup leaves the choice and Next button available.
    p.evaluate('() => {window.originalOpen=window.open;window.open=()=>null}')
    p.locator('#openReadyShow').tap()
    expect(p.locator('#notice')).to_contain_text('Allow pop-ups')
    p.evaluate('() => {window.open=window.originalOpen}')
    ctx.set_offline(True)
    board=launch('#openReadyShow')
    expect(board.locator('.boardNotice')).to_have_text('No scores yet')
    assert p.evaluate('device.dualMode && !device.boardMode && !session')
    assert admin('dashboard')[slug]['devices']==1
    assert not admin('visits&show='+slug)
    print('PASS popup retry, one registration and offline launch')
    p.locator('.boardPrompt').tap()
    p.locator('[data-act="begin:games"]').tap()
    p.evaluate('() => {shuffle = v => v.slice()}')
    p.locator('[data-game=match]').tap()
    p.evaluate("""()=>{const cards=document.querySelectorAll('.match button');
        for(let i=0;i<8;i++){cards[i].click();cards[i+8].click()}}""")
    p.locator('[data-share-score]').tap()
    p.locator('.scoreForm [name=nickname]').fill('Ada')
    p.locator('.scoreForm [name=surname]').fill('Example')
    p.locator('.scoreForm input').last.blur()
    p.locator('.scoreForm strong').click()
    p.locator('.scoreForm button[type=submit]').tap()
    expect(p.locator('.scoreSaved')).to_contain_text('Shared on this PC')
    expect(board.locator('.boardList')).to_contain_text('Ada E.')
    assert 'Example' not in board.locator('body').inner_text()
    assert p.evaluate('async()=> (await BoothSync.queue(key)).scores===1')
    board.locator('.boardList li').tap()
    expect(p.locator('.gameResult')).to_be_visible()
    board.locator('[data-act=expandBoard]').click()
    board.wait_for_function('!!document.fullscreenElement')
    expect(board.locator('[data-act=expandBoard]')).to_be_hidden()
    shot(board,'dual-result')
    board.evaluate('document.exitFullscreen()')
    board.reload()
    expect(board.locator('.boardList')).to_contain_text('Ada E.')
    p.locator('.gameResult [data-back]').tap()
    p.locator('[data-act=standings]').tap()
    expect(p.locator('.boardList')).to_contain_text('Ada E.')
    p.locator('[data-act=backGames]').tap()
    p.locator('[data-act=finish]').tap()
    expect(p.locator('[data-mode=idle]')).to_be_visible()
    print('PASS offline score, fullscreen, visitor board and second screen reload')
    with board.expect_event('close'):
        p.reload()
    expect(p.locator('input[value=dual]')).to_be_checked(timeout=13000)
    shot(p,'dual-start')
    board=launch('#startShow')
    expect(board.locator('.boardList li')).to_have_count(1)
    expect(board.locator('.boardList')).to_contain_text('Ada E.')
    for w,h in [(720,1280),(1280,720)]:
        board.set_viewport_size(dict(width=w,height=h))
        assert board.evaluate('document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight')
    assert p.evaluate('async()=>!(await BoothSync.localScores(crypto.randomUUID(),device.uuid))')
    assert p.evaluate('async()=>!(await BoothSync.localScores(key,crypto.randomUUID()))')
    assert not requests,requests
    print('PASS offline restart, show/device isolation and zero leaderboard polls')
    board.close()
    p.keyboard.press('Control+Alt+s')
    unlock(p,s)
    board=launch('#reopenBoard')
    expect(board.locator('.boardList')).to_contain_text('Ada E.')
    print('PASS staff can reopen the second window while offline')
    assert p.evaluate('async()=> (await BoothSync.queue(key)).scores===1')
    assert not requests,requests
    ctx.set_offline(False)
    deadline=time.monotonic()+24
    while p.evaluate('async()=> (await BoothSync.queue(key)).scores'):
        assert time.monotonic()<deadline, 'Queued score did not sync'
        p.wait_for_timeout(150)
    assert not requests,requests
    scores=p.evaluate("()=>postVisitor('leaderboard',{slug:key,device:device.uuid})")
    assert len(scores['boards']['match'])==1 and scores['boards']['match'][0]['name']=='Ada E.',scores
    assert admin('dashboard')[slug]['devices']==1
    expect(board.locator('.boardList li')).to_have_count(1)
    p.wait_for_function('!checking && !syncing')
    with board.expect_event('close'):
        p.keyboard.press('F4')
        unlock(p,s)
    expect(p.locator('input[value=dual]')).to_be_checked()
    p.locator('label:has(input[value=show])').tap()
    p.locator('#startShow').tap()
    expect(p.locator('.boardSignal')).to_have_text('Live',timeout=14000)
    assert len(ctx.pages)==1 and not p.evaluate('device.dualMode')
    print('PASS one server submission, close on switch, restore normal shared board')
    # Exercise repeated sharing and bounds with a separate local test key.
    ctx.set_offline(True)
    assert p.evaluate('''async () => {
        const slug = crypto.randomUUID(), uuid = crypto.randomUUID();
        const first = crypto.randomUUID();
        const save = (id,score) => BoothSync.saveScore({slug, device:uuid, kind:'score',
          game:'match', id, name:'Player', ts:Date.now()}, score);
        await save(first, 50);
        await save(first, 95);
        await save(first, 65);
        for (let i=1;i<=10;i++) await save(crypto.randomUUID(),i);
        const board = await BoothSync.localScores(slug,uuid);
        return board.match.length===8 && board.match[0].score===95 &&
          board.match[7].score===4 && (await BoothSync.queue(slug)).scores===11;
    }''')
    assert not errors,errors
    print('PASS local best per round, top eight and complete queue')
    browser.close()
