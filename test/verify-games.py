"""End-to-end on the isolated test server. Optionally set B2L_TEST_SHOTS."""
import os
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from client import admin, uuid, URL

seed=next(x for x in admin() if x['slug']=='milan-2027')
seed.pop('survey',None)
slug='games-'+uuid.uuid4().hex
s=admin('save',dict(seed,slug=slug,title='Design Week',version=0,
    games=dict(enabled=True,items=[],puzzle=True,match=True,twentyOne=True,pairs=8),
    modules=dict(checkin=False,badge=False,basket=True,analytics=False),
    attract=dict(mode='welcome',seconds=120,mediaId='',filename='',src='',tap='welcome',hint='')))

def shot(page,name,selector=None):
    if os.getenv('B2L_TEST_SHOTS'):
        target=page.locator(selector).first if selector else page
        target.screenshot(path=Path(os.environ['B2L_TEST_SHOTS'])/(name+'.png'))

positions={}
def fits(page):
    finished=page.locator('.gameResult').count()
    target='.resultPanel' if finished else '.gameHead'
    toolbar=page.locator(target)
    back=toolbar.locator('[data-back]')
    expect(back).to_have_accessible_name('Back to games')
    expect(back).to_have_text('')
    expect(toolbar.locator('[data-game]')).to_have_text('New game')
    expect(toolbar.locator('.roundScore')).to_have_count(1)
    clock=page.locator('.roundClock')
    expect(clock).to_be_visible()
    frozen=clock.inner_text()
    if finished:
        assert page.locator('.gameResult').evaluate("""el=>{
          const s=getComputedStyle(el);
          return s.backgroundColor==='rgba(0, 0, 0, 0)' && s.backdropFilter==='none';
        }""")
    assert all(label not in page.locator('.playing').inner_text() for label in ('Restart','Play again','Total'))
    for w,h in [(320,620),(375,667),(390,844),(568,320),(650,360),(768,1024),(1080,1920),(1920,1080),(1366,768)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(80)
        expect(back.locator('svg')).to_be_visible()
        bounds=back.bounding_box()
        assert 44<=bounds['width']<=60 and abs(bounds['height']-bounds['width'])<1,(w,h,bounds)
        metrics=page.locator('.gameHead .roundScore').evaluate("""el=>[...el.children].map(n=>{
            const r=n.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,n.scrollWidth-n.clientWidth]})""")
        assert all(m[2]<=1 for m in metrics) and abs(metrics[1][0]-w/2)<1,(w,metrics)
        for a,b in zip(positions.setdefault(w,metrics),metrics):
            assert abs(a[0]-b[0])<1 and abs(a[1]-b[1])<1,(w,metrics,positions[w])
        rect=toolbar.bounding_box()
        if finished:
            assert abs(rect['x']+rect['width']/2-w/2)<2 and abs(rect['y']+rect['height']/2-h/2)<2,(rect,w,h)
            assert page.locator('.playing > :not(.gameResult)').evaluate_all('els=>els.every(el=>el.inert)')
        else:
            assert rect['y']+rect['height']<=100,rect
            assert toolbar.evaluate("""el=>{
              const rects=Array.from(el.children,n=>n.getBoundingClientRect());
              return rects.every((r,i)=>rects.slice(i+1).every(s=>
                r.right<=s.left || s.right<=r.left || r.bottom<=s.top || s.bottom<=r.top));
            }"""),(w,h)
        assert toolbar.locator('.roundScore').evaluate("""el=>el.scrollWidth<=el.clientWidth+1 &&
            Math.abs(el.firstElementChild.getBoundingClientRect().top-el.lastElementChild.getBoundingClientRect().top)<1"""),(w,h)
        assert toolbar.locator('[data-game]').evaluate('el=>parseFloat(getComputedStyle(el).fontSize)>0 && el.scrollWidth<=el.clientWidth+1'),(w,h)
        for b in page.locator(('.gameResult' if finished else '.playing')+' button:visible').all():
            bounds=b.bounding_box()
            assert bounds['x']>=-1 and bounds['y']>=-1 and bounds['x']+bounds['width']<=w+1 and bounds['y']+bounds['height']<=h+1,(b,bounds,w,h)

    if finished:
        expect(clock).to_have_text(frozen)
    else:
        expect(clock).not_to_have_text('00:00',timeout=2000)

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel='chrome',headless=True)
    editor=browser.new_context(viewport=dict(width=1366,height=910))
    assert editor.request.post(URL+'api.php?op=login',headers={'X-Studio':'1'},
        data=(Path(__file__).parent/'data'/'runner.json').read_text()).ok
    errors=[]
    studio=editor.new_page()
    studio.set_default_timeout(7500)
    studio.on('pageerror',lambda e: errors.append(str(e)))
    studio.goto(URL+'studio.php?show='+slug+'&page=games')
    form=studio.locator('#gamesForm')
    expect(form.locator('[name=hands]')).to_have_value('5')
    form.locator('[name=hands]').select_option('3')
    form.locator('[name=hands]').select_option('5')
    for game,score,name in [('twentyOne',60,'Key ring'),('twentyOne',150,'Tote bag'),('match',100,'Water bottle'),('puzzle',100,'T-shirt')]:
        section=form.locator('[data-setting='+game+']')
        section.locator('[data-add-level]').click()
        section.locator('.winningScore').last.fill(str(score))
        section.locator('.prizeName').last.fill(name)
    with studio.expect_response('**/api.php?op=save') as saved:
        form.get_by_text('Save games',exact=True).click()
    assert saved.value.ok, saved.value.text()
    studio.reload()
    expect(form.locator('.prizeRow')).to_have_count(4)
    shot(studio,'scoring-settings','[data-setting=twentyOne]')
    studio.locator('[data-act=preview]').click()
    studio.locator('[data-act="begin:games"]').click()
    studio.evaluate("() => {shuffle = v => v.slice()}")
    studio.locator('[data-game=match]').click()
    studio.evaluate('''()=>{const cards=document.querySelectorAll('.match button');
        for(let i=0;i<8;i++){cards[i].click();cards[i+8].click()}}''')
    studio.locator('[data-prize]').click()
    studio.locator('[data-confirm]').click()
    expect(studio.locator('.prizeDetail strong')).to_have_text('DEMO')
    assert not admin('prizes&show='+slug)
    studio.locator('[data-confirm]').click()
    studio.locator('[data-back]').click()
    studio.locator('[data-act=exitpreview]').click()
    context=browser.new_context(has_touch=True,viewport=dict(width=1366,height=768))
    p=context.new_page()
    p.set_default_timeout(7000)
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(URL+'app/')
    p.locator('#pairCode').fill(s['showCode'])
    p.locator('#pairGo').click()
    expect(p.locator('#deviceNumber')).to_have_text('1',timeout=35000)
    p.locator('[data-act="begin:games"]').tap()
    expect(p.locator('.gameSummary')).to_have_count(3)
    shot(p,'games-menu')
    p.evaluate("""() => {
      shuffle = v => v.slice();
      let hand=0;
      freshDeck=()=> ((hand++ % 5 < 3 ? ['10','9','K','8'] : ['8','10','9','K'])
          .reverse().map((rank,i)=>({rank,suit:['♥','♣','♦','♠'][i]})));
    }""")
    context.set_offline(True)
    # Abandon a winning hand. Only a complete set is credited.
    p.locator('[data-game=twentyOne]').tap()
    p.locator('[data-stand]').tap()
    expect(p.locator('.gameHead .roundScore strong')).to_have_text('20 pts')
    p.locator('[data-back]').tap()
    expect(p.locator('.gameSummary b')).to_have_text(['0 pts','0 pts','0 pts'])
    for index,score in enumerate([60,120,180]):
        p.locator('[data-game=twentyOne]').tap()
        for i in range(5):
            expect(p.locator('.moveCount')).to_contain_text('Hand '+str(i+1)+' / 5')
            p.locator('[data-stand]').tap()
            if i==2 and index==0:
                fits(p)
                shot(p,'game-21')
                shot(p,'game-back','.gameNav')
            if i<4:
                assert not p.locator('[data-prize]').count()
                p.locator('[data-next-hand]').tap()
        expect(p.locator('.gameResult strong')).to_have_text('60 pts')
        expect(p.locator('#roundTitle')).to_have_text('You won!')
        expect(p.locator('#roundStats')).to_have_text('3 of 5 hands won · 60 pts')
        assert p.evaluate("gameStanding('twentyOne').total")==score
        if index==0:
            p.locator('[data-prize]').tap()
            expect(p.locator('.prizeDetail h3')).to_have_text('Key ring')
            p.locator('[data-dismiss]').tap()
    fits(p)
    shot(p,'game-21-won')
    p.locator('[data-prize]').tap()
    expect(p.locator('.prizeDetail h3')).to_have_text('Tote bag')
    p.locator('[data-confirm]').tap()
    code=p.locator('.prizeDetail strong').inner_text()
    assert len(code)==14,code
    shot(p,'prize-code','#modal')
    p.locator('[data-confirm]').tap()
    p.locator('[data-back]').tap()
    p.locator('[data-prize=twentyOne]').tap()
    expect(p.locator('.prizeDetail strong')).to_have_text(code)
    p.locator('[data-confirm]').tap()
    assert p.evaluate('async()=>(await BoothSync.queue(key)).prizes')==1
    p.locator('[data-game=match]').tap()
    fits(p)
    p.evaluate('''()=>{const cards=document.querySelectorAll('.match button'); cards[0].click();cards[8].click()}''')
    expect(p.locator('.gameHead .moveCount')).to_have_text('1 move')
    expect(p.locator('.gameHead .roundScore strong')).to_have_text('12 pts')
    shot(p,'match-live')
    p.evaluate("""()=>{const cards=document.querySelectorAll('.match button');
        for(let i=1;i<8;i++){cards[i].click();cards[i+8].click()}}""")
    expect(p.locator('.gameResult strong')).to_have_text('100 pts')
    expect(p.locator('#roundStats')).to_have_text('8 moves · 100 pts')
    expect(p.locator('#roundTitle')).to_have_text('You won!')
    fits(p)
    shot(p,'match-result')
    p.set_viewport_size(dict(width=390,height=844))
    shot(p,'match-result-mobile')
    p.locator('.gameResult [data-game=match]').tap()
    expect(p.locator('.gameHead .moveCount')).to_have_text('0 moves')
    expect(p.locator('.gameHead .roundScore strong')).to_have_text('0 pts')
    expect(p.locator('.roundClock')).to_have_text('00:00')
    assert p.evaluate("gameStanding('match').total")==100
    p.locator('[data-back]').tap()
    p.locator('[data-game=puzzle]').tap()
    fits(p)
    p.wait_for_timeout(1100)
    p.evaluate('''()=>{const el=document.querySelector('[data-piece]');
        el.click();
        document.querySelector('[data-space="'+el.dataset.piece+'"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));
    }''')
    expect(p.locator('.gameHead .roundScore strong')).to_have_text('2 pts')
    shot(p,'game-puzzle')
    shot(p,'puzzle-header','.gameHead')
    p.evaluate("""()=>document.querySelectorAll('[data-piece]:not([hidden])').forEach(el=>{
        el.click();
        document.querySelector('[data-space="'+el.dataset.piece+'"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));
    })""")
    expect(p.locator('.gameResult strong')).to_have_text('100 pts')
    expect(p.locator('#roundTitle')).to_have_text('You won!')
    fits(p)
    shot(p,'puzzle-result')
    p.locator('[data-back]').tap()
    assert p.evaluate('async()=> (await BoothSync.queue(key)).analytics')==0
    assert not admin('prizes&show='+slug)
    p.evaluate("()=>{finish();}")
    p.locator('[data-act="begin:games"]').tap()
    expect(p.locator('.gameSummary b')).to_have_text(['0 pts','0 pts','0 pts'])
    assert not p.locator('[data-prize]').count()
    context.set_offline(False)
    p.evaluate("async()=>await flush()")
    p.wait_for_function('async()=>!(await BoothSync.queue(key)).prizes')
    form.locator('[data-claims]').click()
    studio.locator('.registry input').fill(code)
    expect(studio.locator('.prizeEntry')).to_have_count(1)
    expect(studio.locator('.prizeEntry')).to_contain_text('180 pts')
    shot(studio,'prize-claims','#modal')
    studio.locator('[data-collect]').click()
    studio.locator('[data-collect]').click()
    expect(studio.locator('.prizeEntry')).to_contain_text('Collected')
    # Simulate the next visit with analytics enabled and a three-hand game.
    p.evaluate('''()=>{show.modules.analytics=true; show.games.hands=3;
        freshDeck=()=>['10','9','K','8'].reverse().map(rank=>({rank,suit:'♣'}))}''')
    p.locator('[data-game=twentyOne]').tap()
    for n in range(3):
        p.locator('[data-stand]').tap()
        if n<2: p.locator('[data-next-hand]').tap()
    expect(p.locator('.gameResult strong')).to_have_text('100 pts')
    p.wait_for_function('''async()=>{await flush();return !(await BoothSync.queue(key)).analytics}''')
    assert not admin('visits&show='+slug)
    p.locator('.gameResult [data-back]').tap()
    p.locator('[data-act=finish]').tap()
    expect(p.locator('[data-act="begin:games"]')).to_be_visible()
    # The game's score appears in the report only after the visitor exits.
    deadline=time.monotonic()+7
    while True:
        stats=admin('visits&show='+slug)
        if stats and stats[0]['games'] and stats[0]['games'][-1].get('complete'):
            break
        assert time.monotonic()<deadline, stats
        time.sleep(.1)
    assert len(stats)==1 and stats[0]['kind']=='analytics' and not stats[0]['email'], stats
    assert stats[0]['games'][-1]['points']==100 and stats[0]['games'][-1]['wins']==3
    studio.goto(URL+'studio.php?show='+slug+'&page=analytics')
    expect(studio.get_by_text('Best round',exact=True)).to_be_visible()
    context.set_offline(True)
    p.locator('[data-act="begin:games"]').tap()
    for deck,title in [(['8','10','9','K'],'Dealer won'), (['10','9','9','10'],'It’s a tie!')]:
        p.evaluate("deck=>{freshDeck=()=>deck.slice().reverse().map(rank=>({rank,suit:'♣'}))}",deck)
        p.locator('[data-game=twentyOne]').last.tap()
        for n in range(3):
            p.locator('[data-stand]').tap()
            if n<2: p.locator('[data-next-hand]').tap()
        expect(p.locator('#roundTitle')).to_have_text(title)
        expect(p.locator('#roundStats')).to_have_text('0 of 3 hands won · 0 pts')
        expect(p.locator('.resultCup')).to_have_count(0)
    shot(p,'game-21-tie')
    p.locator('[data-back]').tap()
    for game in ['match','puzzle','twentyOne']:
        p.locator('[data-game='+game+']').tap()
        if game=='match':
            p.locator('.match button').first.tap()
            p.locator('.match button').nth(1).tap()
        if game=='twentyOne': p.locator('[data-stand]').tap()
        if game=='puzzle': p.locator('[data-hint]').tap()
        p.locator('.gameHead [data-game]').tap()
        expect(p.locator('.gameHead .roundScore strong')).to_have_text('0 pts')
        if game=='match': expect(p.locator('.match button.face')).to_have_count(0)
        if game=='puzzle': expect(p.locator('[data-hint]')).to_have_attribute('aria-pressed','false')
        if game=='twentyOne': expect(p.locator('[data-stand]')).to_be_visible()
        p.locator('[data-back]').tap()
    assert not errors,errors
    browser.close()
    print('PASS scoring editor, preview, analytics, multiple hands, 36 pieces, 8 pairs, two tiers, offline claim, visit reset and redemption')
